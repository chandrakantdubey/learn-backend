import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { loadProject } from '../../../../tools/project.mjs';
const { RespParser, simple, error, integer, bulk, array, createStore, createServer } = await loadProject(import.meta.url);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clients = new Set();
after(() => { for (const c of clients) c.destroy(); });

const cmd = (...args) => `*${args.length}\r\n${args.map((a) => `$${Buffer.byteLength(String(a))}\r\n${a}\r\n`).join('')}`;

function clock(start = 1_000_000) {
  let t = start;
  return { now: () => t, advance: (ms) => { t += ms; } };
}

// ------------------------------------------------------------------ parser

test('RespParser: arrays of bulk strings', () => {
  const p = new RespParser();
  assert.deepEqual(p.push(Buffer.from(cmd('SET', 'k', 'v') + cmd('GET', 'k'))), [['SET', 'k', 'v'], ['GET', 'k']]);
});

test('RespParser: inline commands', () => {
  const p = new RespParser();
  assert.deepEqual(p.push(Buffer.from('PING\r\nSET  a   1\r\n')), [['PING'], ['SET', 'a', '1']]);
});

test('RespParser: input split at every byte boundary', () => {
  const bytes = Buffer.from(cmd('SET', 'key', 'va\r\nlue') + 'PING\r\n' + cmd('ECHO', 'héllo'));
  const p = new RespParser();
  const out = [];
  for (const b of bytes) out.push(...p.push(Buffer.from([b])));
  assert.deepEqual(out, [['SET', 'key', 'va\r\nlue'], ['PING'], ['ECHO', 'héllo']]);
});

test('RespParser: bulk lengths count bytes and payloads may contain CRLF', () => {
  const p = new RespParser();
  assert.deepEqual(p.push(Buffer.from('*2\r\n$4\r\nECHO\r\n$8\r\n€\r\nabc\r\n')), [['ECHO', '€\r\nabc']]);
});

test('RespParser: ignores empty arrays and blank inline lines; waits for incomplete commands', () => {
  const p = new RespParser();
  assert.deepEqual(p.push(Buffer.from('*0\r\n\r\n')), []);
  assert.deepEqual(p.push(Buffer.from('*2\r\n$4\r\nECHO\r\n$5\r\nhel')), []);
  assert.deepEqual(p.push(Buffer.from('lo\r\n')), [['ECHO', 'hello']]);
});

test('RespParser: malformed input throws a Protocol error', () => {
  for (const bad of ['*x\r\n', '*1\r\n:5\r\n', '*1\r\n$abc\r\n', '*1\r\n$-5\r\n', '*99999999999\r\n', '*1\r\n$999999999999\r\n']) {
    assert.throws(() => new RespParser().push(Buffer.from(bad)), /^Error: Protocol error/, JSON.stringify(bad));
  }
});

// ------------------------------------------------------------------ encoders

test('encoders', () => {
  assert.equal(String(simple('OK')), '+OK\r\n');
  assert.equal(String(error('ERR boom')), '-ERR boom\r\n');
  assert.equal(String(integer(-3)), ':-3\r\n');
  assert.equal(String(bulk('héllo')), '$6\r\nhéllo\r\n');
  assert.equal(String(bulk('')), '$0\r\n\r\n');
  assert.equal(String(bulk(null)), '$-1\r\n');
  assert.equal(String(array([bulk('a'), integer(1), null])), '*3\r\n$1\r\na\r\n:1\r\n$-1\r\n');
  assert.equal(String(array([])), '*0\r\n');
});

// ------------------------------------------------------------------ commands

function store(options) {
  const s = createStore(options);
  return (...args) => String(s.execute(args.map(String)));
}

test('PING, ECHO, case-insensitive names, unknown commands, arity', () => {
  const run = store();
  assert.equal(run('PING'), '+PONG\r\n');
  assert.equal(run('ping', 'hi'), '$2\r\nhi\r\n');
  assert.equal(run('echo', 'x'), '$1\r\nx\r\n');
  assert.equal(run('FOO', 'a'), "-ERR unknown command 'FOO'\r\n");
  assert.equal(run('get'), "-ERR wrong number of arguments for 'get' command\r\n");
  assert.equal(run('GET', 'a', 'b'), "-ERR wrong number of arguments for 'get' command\r\n");
  assert.equal(run('constructor'), "-ERR unknown command 'constructor'\r\n");
});

test('SET/GET/DEL/EXISTS', () => {
  const run = store();
  assert.equal(run('SET', 'a', '1'), '+OK\r\n');
  assert.equal(run('GET', 'a'), '$1\r\n1\r\n');
  assert.equal(run('GET', 'missing'), '$-1\r\n');
  assert.equal(run('EXISTS', 'a', 'a', 'zz'), ':2\r\n');
  assert.equal(run('DEL', 'a', 'zz'), ':1\r\n');
  assert.equal(run('GET', 'a'), '$-1\r\n');
  assert.equal(run('SET', 'e', ''), '+OK\r\n');
  assert.equal(run('GET', 'e'), '$0\r\n\r\n');
});

test('SET options NX, XX and syntax errors', () => {
  const run = store();
  assert.equal(run('SET', 'k', '1', 'NX'), '+OK\r\n');
  assert.equal(run('SET', 'k', '2', 'NX'), '$-1\r\n');
  assert.equal(run('GET', 'k'), '$1\r\n1\r\n');
  assert.equal(run('SET', 'new', '1', 'XX'), '$-1\r\n');
  assert.equal(run('SET', 'k', '3', 'xx'), '+OK\r\n');
  assert.equal(run('GET', 'k'), '$1\r\n3\r\n');
  assert.match(run('SET', 'k', '1', 'NX', 'XX'), /^-ERR syntax error/);
  assert.match(run('SET', 'k', '1', 'BOGUS'), /^-ERR syntax error/);
  assert.match(run('SET', 'k', '1', 'EX', '0'), /^-ERR/);
  assert.match(run('SET', 'k', '1', 'EX', 'abc'), /^-ERR/);
});

test('expiry: EX, PX, TTL, PTTL, PERSIST, EXPIRE and lazy deletion', () => {
  const c = clock();
  const run = store({ now: c.now });
  run('SET', 'a', '1', 'EX', '10');
  run('SET', 'b', '1', 'PX', '1500');
  run('SET', 'c', '1');
  assert.equal(run('TTL', 'a'), ':10\r\n');
  assert.equal(run('PTTL', 'b'), ':1500\r\n');
  assert.equal(run('TTL', 'c'), ':-1\r\n');
  assert.equal(run('TTL', 'nope'), ':-2\r\n');
  assert.equal(run('PTTL', 'nope'), ':-2\r\n');
  c.advance(4000);
  assert.equal(run('TTL', 'a'), ':6\r\n');
  assert.equal(run('EXPIRE', 'c', '5'), ':1\r\n');
  assert.equal(run('EXPIRE', 'nope', '5'), ':0\r\n');
  assert.equal(run('PERSIST', 'c'), ':1\r\n');
  assert.equal(run('PERSIST', 'c'), ':0\r\n');
  assert.equal(run('TTL', 'c'), ':-1\r\n');
  c.advance(6000);
  assert.equal(run('GET', 'a'), '$-1\r\n');
  assert.equal(run('EXISTS', 'b'), ':0\r\n');
  assert.equal(run('TYPE', 'a'), '+none\r\n');
  assert.equal(run('DBSIZE'), ':1\r\n');
});

test('SET clears a previous TTL; EXPIRE 0 or negative deletes', () => {
  const c = clock();
  const run = store({ now: c.now });
  run('SET', 'a', '1', 'EX', '5');
  run('SET', 'a', '2');
  assert.equal(run('TTL', 'a'), ':-1\r\n');
  assert.equal(run('PEXPIRE', 'a', '-1'), ':1\r\n');
  assert.equal(run('EXISTS', 'a'), ':0\r\n');
});

test('INCR, DECR, INCRBY and integer errors', () => {
  const run = store();
  assert.equal(run('INCR', 'n'), ':1\r\n');
  assert.equal(run('INCRBY', 'n', '10'), ':11\r\n');
  assert.equal(run('DECR', 'n'), ':10\r\n');
  assert.equal(run('GET', 'n'), '$2\r\n10\r\n');
  run('SET', 's', 'abc');
  assert.equal(run('INCR', 's'), '-ERR value is not an integer or out of range\r\n');
  assert.equal(run('INCRBY', 'n', 'x'), '-ERR value is not an integer or out of range\r\n');
  run('SET', 'big', '9007199254740991');
  assert.match(run('INCR', 'big'), /^-ERR/);
});

test('APPEND, STRLEN, MGET, MSET', () => {
  const run = store();
  assert.equal(run('APPEND', 'k', 'héllo'), ':6\r\n');
  assert.equal(run('APPEND', 'k', '!'), ':7\r\n');
  assert.equal(run('STRLEN', 'k'), ':7\r\n');
  assert.equal(run('STRLEN', 'none'), ':0\r\n');
  assert.equal(run('MSET', 'a', '1', 'b', '2'), '+OK\r\n');
  assert.equal(run('MGET', 'a', 'zz', 'b'), '*3\r\n$1\r\n1\r\n$-1\r\n$1\r\n2\r\n');
  assert.match(run('MSET', 'a'), /^-ERR/);
});

test('KEYS with glob patterns, TYPE, FLUSHALL', () => {
  const run = store();
  run('MSET', 'user:1', 'a', 'user:2', 'b', 'order:1', 'c', 'a.b', 'd');
  assert.equal(run('KEYS', 'user:*'), '*2\r\n$6\r\nuser:1\r\n$6\r\nuser:2\r\n');
  assert.equal(run('KEYS', 'user:?'), '*2\r\n$6\r\nuser:1\r\n$6\r\nuser:2\r\n');
  assert.equal(run('KEYS', 'a.b'), '*1\r\n$3\r\na.b\r\n');
  assert.equal(run('KEYS', 'aXb'), '*0\r\n');
  assert.equal(run('KEYS', '*:[12]'), '*3\r\n$6\r\nuser:1\r\n$6\r\nuser:2\r\n$7\r\norder:1\r\n');
  assert.equal(run('TYPE', 'user:1'), '+string\r\n');
  assert.equal(run('FLUSHALL'), '+OK\r\n');
  assert.equal(run('DBSIZE'), ':0\r\n');
});

test('lists', () => {
  const run = store();
  assert.equal(run('RPUSH', 'l', 'a', 'b', 'c'), ':3\r\n');
  assert.equal(run('LPUSH', 'l', 'z', 'y'), ':5\r\n'); // y z a b c
  assert.equal(run('LRANGE', 'l', '0', '-1'), '*5\r\n$1\r\ny\r\n$1\r\nz\r\n$1\r\na\r\n$1\r\nb\r\n$1\r\nc\r\n');
  assert.equal(run('LRANGE', 'l', '1', '2'), '*2\r\n$1\r\nz\r\n$1\r\na\r\n');
  assert.equal(run('LRANGE', 'l', '-2', '-1'), '*2\r\n$1\r\nb\r\n$1\r\nc\r\n');
  assert.equal(run('LRANGE', 'l', '3', '100'), '*2\r\n$1\r\nb\r\n$1\r\nc\r\n');
  assert.equal(run('LRANGE', 'l', '10', '20'), '*0\r\n');
  assert.equal(run('LRANGE', 'nope', '0', '-1'), '*0\r\n');
  assert.equal(run('LLEN', 'l'), ':5\r\n');
  assert.equal(run('LPOP', 'l'), '$1\r\ny\r\n');
  assert.equal(run('RPOP', 'l'), '$1\r\nc\r\n');
  assert.equal(run('TYPE', 'l'), '+list\r\n');
  run('LPOP', 'l'); run('LPOP', 'l'); run('LPOP', 'l');
  assert.equal(run('LPOP', 'l'), '$-1\r\n');
  assert.equal(run('EXISTS', 'l'), ':0\r\n', 'empty lists are deleted');
});

test('hashes', () => {
  const run = store();
  assert.equal(run('HSET', 'h', 'a', '1', 'b', '2'), ':2\r\n');
  assert.equal(run('HSET', 'h', 'a', '9', 'c', '3'), ':1\r\n');
  assert.equal(run('HGET', 'h', 'a'), '$1\r\n9\r\n');
  assert.equal(run('HGET', 'h', 'zz'), '$-1\r\n');
  assert.equal(run('HLEN', 'h'), ':3\r\n');
  assert.equal(run('HGETALL', 'h'), '*6\r\n$1\r\na\r\n$1\r\n9\r\n$1\r\nb\r\n$1\r\n2\r\n$1\r\nc\r\n$1\r\n3\r\n');
  assert.equal(run('HDEL', 'h', 'a', 'zz'), ':1\r\n');
  assert.equal(run('TYPE', 'h'), '+hash\r\n');
  run('HDEL', 'h', 'b', 'c');
  assert.equal(run('EXISTS', 'h'), ':0\r\n');
  assert.equal(run('HGETALL', 'h'), '*0\r\n');
  assert.match(run('HSET', 'h', 'a'), /^-ERR wrong number/);
});

test('WRONGTYPE errors', () => {
  const run = store();
  run('RPUSH', 'l', 'x');
  run('HSET', 'h', 'a', '1');
  run('SET', 's', '1');
  const wrong = '-WRONGTYPE Operation against a key holding the wrong kind of value\r\n';
  assert.equal(run('GET', 'l'), wrong);
  assert.equal(run('GET', 'h'), wrong);
  assert.equal(run('LPUSH', 's', 'x'), wrong);
  assert.equal(run('HGET', 'l', 'a'), wrong);
  assert.equal(run('INCR', 'h'), wrong);
  assert.equal(run('LLEN', 'h'), wrong);
  assert.equal(run('SET', 'l', 'overwrites'), '+OK\r\n', 'SET replaces any type');
});

test('TTL survives pushes but not SET; expired lists vanish', () => {
  const c = clock();
  const run = store({ now: c.now });
  run('RPUSH', 'l', 'a');
  run('EXPIRE', 'l', '10');
  run('RPUSH', 'l', 'b');
  assert.equal(run('TTL', 'l'), ':10\r\n');
  c.advance(10_000);
  assert.equal(run('LLEN', 'l'), ':0\r\n');
  assert.equal(run('TYPE', 'l'), '+none\r\n');
});

// ------------------------------------------------------------------ server

async function startServer(t, options) {
  const server = createServer(options);
  const sockets = new Set();
  server.on('connection', (s) => { sockets.add(s); s.on('close', () => sockets.delete(s)); });
  t.after(() => { for (const s of sockets) s.destroy(); server.close(); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return server.address().port;
}

function client(port) {
  const socket = net.connect(port, '127.0.0.1');
  clients.add(socket);
  const c = { socket, data: '', closed: false };
  socket.setEncoding('utf8');
  socket.on('data', (d) => { c.data += d; });
  socket.on('close', () => { c.closed = true; });
  socket.on('error', () => {});
  c.until = async (cond, ms = 1500) => { for (let i = 0; i < ms / 10 && !cond(); i++) await sleep(10); return cond(); };
  return c;
}

test('server: round trip with a RESP client', async (t) => {
  const port = await startServer(t);
  const c = client(port);
  c.socket.write(cmd('SET', 'greeting', 'hello') + cmd('GET', 'greeting'));
  await c.until(() => c.data.length >= '+OK\r\n$5\r\nhello\r\n'.length);
  assert.equal(c.data, '+OK\r\n$5\r\nhello\r\n');
});

test('server: pipelined commands answered in order, even split across packets', async (t) => {
  const port = await startServer(t);
  const c = client(port);
  c.socket.setNoDelay(true);
  const bytes = Buffer.from(cmd('INCR', 'n') + 'INCR n\r\n' + cmd('INCR', 'n') + cmd('GET', 'n'));
  for (let i = 0; i < bytes.length; i += 5) { c.socket.write(bytes.subarray(i, i + 5)); await sleep(2); }
  const expected = ':1\r\n:2\r\n:3\r\n$1\r\n3\r\n';
  await c.until(() => c.data.length >= expected.length);
  assert.equal(c.data, expected);
});

test('server: connections share one keyspace', async (t) => {
  const port = await startServer(t);
  const a = client(port);
  const b = client(port);
  a.socket.write(cmd('SET', 'shared', '42'));
  await a.until(() => a.data === '+OK\r\n');
  b.socket.write(cmd('GET', 'shared'));
  await b.until(() => b.data.length >= 8);
  assert.equal(b.data, '$2\r\n42\r\n');
});

test('server: expiry uses the injected clock', async (t) => {
  const c = clock();
  const port = await startServer(t, { now: c.now });
  const k = client(port);
  k.socket.write(cmd('SET', 'a', '1', 'EX', '5') + cmd('TTL', 'a'));
  await k.until(() => k.data.includes(':5\r\n'));
  c.advance(6000);
  k.socket.write(cmd('GET', 'a'));
  await k.until(() => k.data.endsWith('$-1\r\n'));
  assert.ok(k.data.endsWith('$-1\r\n'));
});

test('server: QUIT replies OK and closes; commands after it are ignored', async (t) => {
  const port = await startServer(t);
  const c = client(port);
  c.socket.write(cmd('QUIT') + cmd('SET', 'x', '1'));
  await c.until(() => c.closed);
  assert.equal(c.data, '+OK\r\n');
  const d = client(port);
  d.socket.write(cmd('EXISTS', 'x'));
  await d.until(() => d.data.length >= 4);
  assert.equal(d.data, ':0\r\n');
});

test('server: protocol errors get an error reply and the connection is closed', async (t) => {
  const port = await startServer(t);
  const c = client(port);
  c.socket.write('*1\r\n:oops\r\n');
  await c.until(() => c.closed);
  assert.match(c.data, /^-ERR Protocol error/);
});

test('server: a large value survives chunked delivery', async (t) => {
  const port = await startServer(t);
  const c = client(port);
  const value = 'x'.repeat(300_000);
  c.socket.write(cmd('SET', 'big', value) + cmd('STRLEN', 'big'));
  await c.until(() => c.data.includes(':300000\r\n'), 3000);
  assert.equal(c.data, '+OK\r\n:300000\r\n');
});
