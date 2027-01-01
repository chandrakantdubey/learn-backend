import net from 'node:net';

const MAX_BULK = 512 * 1024 * 1024;
const MAX_ARRAY = 1_048_576;
const protocolError = (msg) => new Error(`Protocol error: ${msg}`);

export class RespParser {
  #buf = Buffer.alloc(0);

  push(chunk) {
    this.#buf = this.#buf.length ? Buffer.concat([this.#buf, chunk]) : chunk;
    const commands = [];
    let pos = 0;
    for (;;) {
      const result = this.#parseCommand(pos);
      if (!result) break;
      pos = result.next;
      if (result.args.length) commands.push(result.args);
    }
    this.#buf = this.#buf.subarray(pos);
    return commands;
  }

  #line(pos) {
    const end = this.#buf.indexOf('\r\n', pos);
    return end === -1 ? null : { text: this.#buf.toString('utf8', pos, end), next: end + 2 };
  }

  #parseCommand(pos) {
    if (pos >= this.#buf.length) return null;
    if (this.#buf[pos] !== 0x2a /* * */) {
      const line = this.#line(pos);
      if (!line) {
        if (this.#buf.length - pos > 64 * 1024) throw protocolError('too big inline request');
        return null;
      }
      return { args: line.text.trim().split(/\s+/).filter(Boolean), next: line.next };
    }
    const header = this.#line(pos);
    if (!header) return null;
    const count = Number(header.text.slice(1));
    if (!Number.isInteger(count) || count > MAX_ARRAY) throw protocolError('invalid multibulk length');
    if (count <= 0) return { args: [], next: header.next };
    const args = [];
    let cursor = header.next;
    for (let i = 0; i < count; i++) {
      if (cursor >= this.#buf.length) return null;
      if (this.#buf[cursor] !== 0x24 /* $ */) throw protocolError(`expected '$', got '${String.fromCharCode(this.#buf[cursor])}'`);
      const lenLine = this.#line(cursor);
      if (!lenLine) return null;
      if (!/^\d+$/.test(lenLine.text.slice(1))) throw protocolError('invalid bulk length');
      const len = Number(lenLine.text.slice(1));
      if (len > MAX_BULK) throw protocolError('invalid bulk length');
      if (this.#buf.length < lenLine.next + len + 2) return null;
      args.push(this.#buf.toString('utf8', lenLine.next, lenLine.next + len));
      cursor = lenLine.next + len + 2;
    }
    return { args, next: cursor };
  }
}

export const simple = (str) => `+${str}\r\n`;
export const error = (str) => `-${str}\r\n`;
export const integer = (n) => `:${n}\r\n`;
export const bulk = (s) => (s === null || s === undefined ? '$-1\r\n' : `$${Buffer.byteLength(s)}\r\n${s}\r\n`);
export const array = (items) => `*${items.length}\r\n${items.map((i) => (i === null ? '$-1\r\n' : i)).join('')}`;

const WRONGTYPE = error('WRONGTYPE Operation against a key holding the wrong kind of value');
const NOT_INT = error('ERR value is not an integer or out of range');
const SYNTAX = error('ERR syntax error');

function globToRegExp(pattern) {
  let out = '^';
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '*') out += '.*';
    else if (c === '?') out += '.';
    else if (c === '[') {
      const end = pattern.indexOf(']', i + 1);
      if (end === -1) out += '\\[';
      else { out += `[${pattern.slice(i + 1, end).replace(/\\/g, '\\\\')}]`; i = end; }
    } else out += c.replace(/[.+^${}()|\\]/g, '\\$&');
  }
  return new RegExp(`${out}$`, 's');
}

const parseInteger = (s) => (/^-?\d+$/.test(s) && Number.isSafeInteger(Number(s)) ? Number(s) : null);

export function createStore({ now = Date.now } = {}) {
  const data = new Map(); // key -> { type, value, expiresAt }

  function entry(key) {
    const e = data.get(key);
    if (e && e.expiresAt !== undefined && e.expiresAt <= now()) {
      data.delete(key);
      return undefined;
    }
    return e;
  }

  function typed(key, type) {
    const e = entry(key);
    if (e && e.type !== type) return { wrong: true };
    return { e };
  }

  const cleanup = (key, e) => { if (e && ((e.type === 'list' && e.value.length === 0) || (e.type === 'hash' && e.value.size === 0))) data.delete(key); };

  const commands = {
    ping: { arity: [0, 1], run: ([m]) => (m === undefined ? simple('PONG') : bulk(m)) },
    echo: { arity: [1, 1], run: ([m]) => bulk(m) },

    set: {
      arity: [2, Infinity],
      run([key, value, ...opts]) {
        let ttl; let nx = false; let xx = false;
        for (let i = 0; i < opts.length; i++) {
          const o = opts[i].toUpperCase();
          if (o === 'NX') nx = true;
          else if (o === 'XX') xx = true;
          else if ((o === 'EX' || o === 'PX') && i + 1 < opts.length) {
            const n = parseInteger(opts[++i]);
            if (n === null || n <= 0) return error('ERR invalid expire time in \'set\' command');
            ttl = o === 'EX' ? n * 1000 : n;
          } else return SYNTAX;
        }
        if (nx && xx) return SYNTAX;
        const exists = entry(key) !== undefined;
        if ((nx && exists) || (xx && !exists)) return bulk(null);
        data.set(key, { type: 'string', value, expiresAt: ttl === undefined ? undefined : now() + ttl });
        return simple('OK');
      },
    },
    get: {
      arity: [1, 1],
      run([key]) {
        const { e, wrong } = typed(key, 'string');
        return wrong ? WRONGTYPE : bulk(e ? e.value : null);
      },
    },
    del: { arity: [1, Infinity], run: (keys) => integer(keys.filter((k) => entry(k) && data.delete(k)).length) },
    exists: { arity: [1, Infinity], run: (keys) => integer(keys.filter((k) => entry(k)).length) },
    incrby: { arity: [2, 2], run: ([key, n]) => incr(key, parseInteger(n)) },
    incr: { arity: [1, 1], run: ([key]) => incr(key, 1) },
    decr: { arity: [1, 1], run: ([key]) => incr(key, -1) },
    append: {
      arity: [2, 2],
      run([key, value]) {
        const { e, wrong } = typed(key, 'string');
        if (wrong) return WRONGTYPE;
        if (e) e.value += value; else data.set(key, { type: 'string', value });
        return integer(Buffer.byteLength((e ?? data.get(key)).value));
      },
    },
    strlen: {
      arity: [1, 1],
      run([key]) {
        const { e, wrong } = typed(key, 'string');
        return wrong ? WRONGTYPE : integer(e ? Buffer.byteLength(e.value) : 0);
      },
    },
    mget: { arity: [1, Infinity], run: (keys) => array(keys.map((k) => { const e = entry(k); return e?.type === 'string' ? bulk(e.value) : null; })) },
    mset: {
      arity: [2, Infinity],
      run(args) {
        if (args.length % 2) return error("ERR wrong number of arguments for 'mset' command");
        for (let i = 0; i < args.length; i += 2) data.set(args[i], { type: 'string', value: args[i + 1] });
        return simple('OK');
      },
    },

    expire: { arity: [2, 2], run: ([k, s]) => expireAt(k, parseInteger(s), 1000) },
    pexpire: { arity: [2, 2], run: ([k, ms]) => expireAt(k, parseInteger(ms), 1) },
    ttl: { arity: [1, 1], run: ([k]) => ttl(k, true) },
    pttl: { arity: [1, 1], run: ([k]) => ttl(k, false) },
    persist: {
      arity: [1, 1],
      run([k]) {
        const e = entry(k);
        if (!e || e.expiresAt === undefined) return integer(0);
        e.expiresAt = undefined;
        return integer(1);
      },
    },
    type: { arity: [1, 1], run: ([k]) => simple(entry(k)?.type ?? 'none') },
    keys: {
      arity: [1, 1],
      run([pattern]) {
        const re = globToRegExp(pattern);
        return array([...data.keys()].filter((k) => entry(k) && re.test(k)).map(bulk));
      },
    },
    dbsize: { arity: [0, 0], run: () => integer([...data.keys()].filter((k) => entry(k)).length) },
    flushall: { arity: [0, 0], run: () => { data.clear(); return simple('OK'); } },

    lpush: { arity: [2, Infinity], run: ([k, ...v]) => push(k, v, true) },
    rpush: { arity: [2, Infinity], run: ([k, ...v]) => push(k, v, false) },
    lpop: { arity: [1, 1], run: ([k]) => pop(k, true) },
    rpop: { arity: [1, 1], run: ([k]) => pop(k, false) },
    llen: {
      arity: [1, 1],
      run([k]) {
        const { e, wrong } = typed(k, 'list');
        return wrong ? WRONGTYPE : integer(e ? e.value.length : 0);
      },
    },
    lrange: {
      arity: [3, 3],
      run([k, a, b]) {
        const { e, wrong } = typed(k, 'list');
        if (wrong) return WRONGTYPE;
        let start = parseInteger(a); let stop = parseInteger(b);
        if (start === null || stop === null) return NOT_INT;
        if (!e) return array([]);
        const n = e.value.length;
        if (start < 0) start = Math.max(0, n + start);
        if (stop < 0) stop = n + stop;
        return array(e.value.slice(start, Math.min(stop, n - 1) + 1).map(bulk));
      },
    },

    hset: {
      arity: [3, Infinity],
      run([k, ...pairs]) {
        if (pairs.length % 2) return error("ERR wrong number of arguments for 'hset' command");
        const { e, wrong } = typed(k, 'hash');
        if (wrong) return WRONGTYPE;
        const h = e ?? { type: 'hash', value: new Map() };
        if (!e) data.set(k, h);
        let added = 0;
        for (let i = 0; i < pairs.length; i += 2) { if (!h.value.has(pairs[i])) added++; h.value.set(pairs[i], pairs[i + 1]); }
        return integer(added);
      },
    },
    hget: {
      arity: [2, 2],
      run([k, f]) {
        const { e, wrong } = typed(k, 'hash');
        return wrong ? WRONGTYPE : bulk(e?.value.get(f) ?? null);
      },
    },
    hgetall: {
      arity: [1, 1],
      run([k]) {
        const { e, wrong } = typed(k, 'hash');
        return wrong ? WRONGTYPE : array(e ? [...e.value].flat().map(bulk) : []);
      },
    },
    hdel: {
      arity: [2, Infinity],
      run([k, ...fields]) {
        const { e, wrong } = typed(k, 'hash');
        if (wrong) return WRONGTYPE;
        if (!e) return integer(0);
        const n = fields.filter((f) => e.value.delete(f)).length;
        cleanup(k, e);
        return integer(n);
      },
    },
    hlen: {
      arity: [1, 1],
      run([k]) {
        const { e, wrong } = typed(k, 'hash');
        return wrong ? WRONGTYPE : integer(e ? e.value.size : 0);
      },
    },
  };

  function incr(key, by) {
    if (by === null) return NOT_INT;
    const { e, wrong } = typed(key, 'string');
    if (wrong) return WRONGTYPE;
    const current = e ? parseInteger(e.value) : 0;
    if (current === null || !Number.isSafeInteger(current + by)) return NOT_INT;
    if (e) e.value = String(current + by); else data.set(key, { type: 'string', value: String(current + by) });
    return integer(current + by);
  }

  function expireAt(key, amount, unit) {
    if (amount === null) return NOT_INT;
    const e = entry(key);
    if (!e) return integer(0);
    e.expiresAt = now() + amount * unit;
    if (e.expiresAt <= now()) data.delete(key);
    return integer(1);
  }

  function ttl(key, seconds) {
    const e = entry(key);
    if (!e) return integer(-2);
    if (e.expiresAt === undefined) return integer(-1);
    const ms = e.expiresAt - now();
    return integer(seconds ? Math.round(ms / 1000) : ms);
  }

  function push(key, values, left) {
    const { e, wrong } = typed(key, 'list');
    if (wrong) return WRONGTYPE;
    const list = e ?? { type: 'list', value: [] };
    if (!e) data.set(key, list);
    for (const v of values) left ? list.value.unshift(v) : list.value.push(v);
    return integer(list.value.length);
  }

  function pop(key, left) {
    const { e, wrong } = typed(key, 'list');
    if (wrong) return WRONGTYPE;
    if (!e) return bulk(null);
    const v = left ? e.value.shift() : e.value.pop();
    cleanup(key, e);
    return bulk(v);
  }

  return {
    execute(args) {
      const name = args[0].toLowerCase();
      const cmd = Object.hasOwn(commands, name) ? commands[name] : undefined;
      if (!cmd) return error(`ERR unknown command '${args[0]}'`);
      const argc = args.length - 1;
      if (argc < cmd.arity[0] || argc > cmd.arity[1]) return error(`ERR wrong number of arguments for '${name}' command`);
      return cmd.run(args.slice(1));
    },
  };
}

export function createServer({ now = Date.now } = {}) {
  const store = createStore({ now });
  return net.createServer((socket) => {
    const parser = new RespParser();
    socket.on('error', () => socket.destroy());
    socket.on('data', (chunk) => {
      let commands;
      try {
        commands = parser.push(chunk);
      } catch (err) {
        socket.end(error(`ERR ${err.message}`));
        return;
      }
      let out = '';
      for (const args of commands) {
        if (args[0].toUpperCase() === 'QUIT') {
          socket.end(out + simple('OK'));
          return;
        }
        out += store.execute(args);
      }
      if (out) socket.write(out);
    });
  });
}
