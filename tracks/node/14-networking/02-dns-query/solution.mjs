import dgram from 'node:dgram';
import { randomInt } from 'node:crypto';

export const TYPES = { A: 1, CNAME: 5, AAAA: 28 };
const TYPE_NAMES = { 1: 'A', 5: 'CNAME', 28: 'AAAA' };
const MAX_NAME = 255;

export function encodeName(name) {
  if (typeof name !== 'string' || /[^\x00-\x7f]/.test(name)) throw new Error('name must be an ASCII string');
  if (name.endsWith('.')) name = name.slice(0, -1);
  const parts = [];
  if (name !== '') {
    for (const label of name.split('.')) {
      if (label.length === 0) throw new Error('empty label');
      if (label.length > 63) throw new Error('label longer than 63 bytes');
      parts.push(Buffer.from([label.length]), Buffer.from(label, 'ascii'));
    }
  }
  parts.push(Buffer.from([0]));
  const out = Buffer.concat(parts);
  if (out.length > MAX_NAME) throw new Error('name longer than 255 bytes');
  return out;
}

export function buildQuery({ id, name, type = 'A', rd = true }) {
  if (!Number.isInteger(id) || id < 0 || id > 0xffff) throw new Error('id must be 0..65535');
  if (!(type in TYPES)) throw new Error(`unsupported type ${type}`);
  const header = Buffer.alloc(12);
  header.writeUInt16BE(id, 0);
  header.writeUInt16BE(rd ? 0x0100 : 0, 2);
  header.writeUInt16BE(1, 4); // QDCOUNT
  const tail = Buffer.alloc(4);
  tail.writeUInt16BE(TYPES[type], 0);
  tail.writeUInt16BE(1, 2); // class IN
  return Buffer.concat([header, encodeName(name), tail]);
}

function malformed(why) {
  const err = new Error(`malformed message: ${why}`);
  err.code = 'MALFORMED';
  return err;
}

// Returns the decoded name and the offset just after the name as it appears at `start`.
function readName(buf, start) {
  const labels = [];
  let pos = start;
  let next = -1; // where the caller continues: set at the first pointer
  let total = 1;
  for (;;) {
    if (pos >= buf.length) throw malformed('name runs past the end');
    const len = buf[pos];
    if ((len & 0xc0) === 0xc0) {
      if (pos + 1 >= buf.length) throw malformed('truncated pointer');
      const target = ((len & 0x3f) << 8) | buf[pos + 1];
      // Pointing strictly backwards guarantees the walk terminates.
      if (target >= pos) throw malformed('pointer does not point backwards');
      if (next < 0) next = pos + 2;
      pos = target;
    } else if ((len & 0xc0) !== 0) {
      throw malformed('reserved label type');
    } else if (len === 0) {
      return { name: labels.join('.'), next: next < 0 ? pos + 1 : next };
    } else {
      if (pos + 1 + len > buf.length) throw malformed('label runs past the end');
      total += len + 1;
      if (total > MAX_NAME) throw malformed('name too long');
      labels.push(buf.toString('latin1', pos + 1, pos + 1 + len));
      pos += 1 + len;
    }
  }
}

function need(buf, pos, n) {
  if (pos + n > buf.length) throw malformed('truncated');
}

export function decodeResponse(buf) {
  need(buf, 0, 12);
  const flags = buf.readUInt16BE(2);
  const qd = buf.readUInt16BE(4);
  const an = buf.readUInt16BE(6);
  const out = {
    id: buf.readUInt16BE(0),
    qr: Boolean(flags & 0x8000),
    opcode: (flags >> 11) & 0xf,
    aa: Boolean(flags & 0x0400),
    tc: Boolean(flags & 0x0200),
    rd: Boolean(flags & 0x0100),
    ra: Boolean(flags & 0x0080),
    rcode: flags & 0xf,
    questions: [],
    answers: [],
  };
  let pos = 12;
  for (let i = 0; i < qd; i++) {
    const { name, next } = readName(buf, pos);
    need(buf, next, 4);
    out.questions.push({ name, type: TYPE_NAMES[buf.readUInt16BE(next)] ?? buf.readUInt16BE(next) });
    pos = next + 4;
  }
  for (let i = 0; i < an; i++) {
    const { name, next } = readName(buf, pos);
    need(buf, next, 10);
    const code = buf.readUInt16BE(next);
    const ttl = buf.readUInt32BE(next + 4);
    const rdlen = buf.readUInt16BE(next + 8);
    const start = next + 10;
    need(buf, start, rdlen);
    const rdata = buf.subarray(start, start + rdlen);
    let data;
    if (code === 1) {
      if (rdlen !== 4) throw malformed('A record must have 4 bytes');
      data = [...rdata].join('.');
    } else if (code === 28) {
      if (rdlen !== 16) throw malformed('AAAA record must have 16 bytes');
      const groups = [];
      for (let g = 0; g < 16; g += 2) groups.push(rdata.readUInt16BE(g).toString(16).padStart(4, '0'));
      data = groups.join(':');
    } else if (code === 5) {
      const target = readName(buf, start);
      if (target.next > start + rdlen) throw malformed('CNAME runs past its rdata');
      data = target.name;
    } else {
      data = rdata.toString('hex');
    }
    out.answers.push({ name, type: TYPE_NAMES[code] ?? code, ttl, data });
    pos = start + rdlen;
  }
  return out;
}

export function addressesFor(response, name, type = 'A') {
  const norm = (s) => s.toLowerCase().replace(/\.$/, '');
  let current = norm(name);
  const seen = new Set();
  while (!seen.has(current)) {
    seen.add(current);
    const alias = response.answers.find((r) => r.type === 'CNAME' && norm(r.name) === current);
    if (!alias) break;
    current = norm(alias.data);
  }
  return response.answers.filter((r) => r.type === type && norm(r.name) === current).map((r) => r.data);
}

export function resolve({ host = '127.0.0.1', port, name, type = 'A', id = randomInt(0, 0x10000), timeoutMs = 2000 }) {
  return new Promise((resolvePromise, reject) => {
    let query;
    try {
      query = buildQuery({ id, name, type });
    } catch (err) {
      reject(err);
      return;
    }
    const socket = dgram.createSocket('udp4');
    let done = false;
    const finish = (fn, value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      socket.close();
      fn(value);
    };
    const timer = setTimeout(() => {
      const err = new Error(`no response within ${timeoutMs} ms`);
      err.code = 'ETIMEDOUT';
      finish(reject, err);
    }, timeoutMs);
    socket.on('error', (err) => finish(reject, err));
    socket.on('message', (msg, rinfo) => {
      if (rinfo.port !== port || rinfo.address !== host) return;
      if (msg.length < 2 || msg.readUInt16BE(0) !== id) return;
      try {
        const res = decodeResponse(msg);
        if (!res.qr) return;
        finish(resolvePromise, res);
      } catch (err) {
        finish(reject, err);
      }
    });
    socket.send(query, port, host, (err) => {
      if (err) finish(reject, err);
    });
  });
}
