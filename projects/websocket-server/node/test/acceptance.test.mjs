import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { loadProject } from '../../../../tools/project.mjs';
const { acceptKey, encodeFrame, FrameParser, ProtocolError, createWebSocketServer, attachChat } = await loadProject(import.meta.url);

const MASK = Buffer.from([0x37, 0xfa, 0x21, 0x3d]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- independent, minimal helpers used only by the tests ----
function rawFrame({ fin = true, rsv = 0, opcode, payload = Buffer.alloc(0), mask = MASK, lenForm }) {
  const len = payload.length;
  const form = lenForm ?? (len < 126 ? 7 : len <= 0xffff ? 16 : 64);
  const parts = [Buffer.from([(fin ? 0x80 : 0) | rsv | opcode])];
  const m = mask ? 0x80 : 0;
  if (form === 7) parts.push(Buffer.from([m | len]));
  else if (form === 16) { const b = Buffer.alloc(3); b[0] = m | 126; b.writeUInt16BE(len, 1); parts.push(b); }
  else { const b = Buffer.alloc(9); b[0] = m | 127; b.writeBigUInt64BE(BigInt(len), 1); parts.push(b); }
  if (mask) {
    parts.push(mask, Buffer.from(payload.map((x, i) => x ^ mask[i % 4])));
  } else parts.push(payload);
  return Buffer.concat(parts);
}

async function startHttp(t, setup) {
  const server = http.createServer((req, res) => { res.statusCode = 404; res.end(); });
  const sockets = new Set();
  server.on('connection', (s) => { sockets.add(s); s.on('close', () => sockets.delete(s)); });
  setup(server);
  t.after(() => { for (const s of sockets) s.destroy(); server.close(); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return server.address().port;
}

// Simpler, explicit client used by the tests
const openClients = new Set();
after(() => { for (const s of openClients) s.destroy(); });
function open(port, { headers = {}, method = 'GET', key = 'dGhlIHNhbXBsZSBub25jZQ==' } = {}) {
  const socket = net.connect(port, '127.0.0.1');
  const client = { socket, head: null, frames: [], closed: false, buffer: Buffer.alloc(0) };
  openClients.add(socket);
  socket.on('error', () => {});
  socket.on('close', () => { client.closed = true; });
  socket.on('data', (chunk) => {
    client.buffer = Buffer.concat([client.buffer, chunk]);
    if (!client.head) {
      const end = client.buffer.indexOf('\r\n\r\n');
      if (end === -1) return;
      client.head = client.buffer.subarray(0, end).toString();
      client.buffer = client.buffer.subarray(end + 4);
    }
    for (;;) {
      const b = client.buffer;
      if (b.length < 2) break;
      let len = b[1] & 0x7f;
      let off = 2;
      if (len === 126) { if (b.length < 4) break; len = b.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (b.length < 10) break; len = Number(b.readBigUInt64BE(2)); off = 10; }
      if (b.length < off + len) break;
      client.frames.push({ fin: (b[0] & 0x80) !== 0, opcode: b[0] & 0xf, payload: Buffer.from(b.subarray(off, off + len)) });
      client.buffer = b.subarray(off + len);
    }
  });
  let lines = [`${method} /chat HTTP/1.1`, 'Host: localhost', 'Upgrade: websocket', 'Connection: Upgrade', `Sec-WebSocket-Key: ${key}`, 'Sec-WebSocket-Version: 13'];
  for (const [k, v] of Object.entries(headers)) {
    lines = lines.filter((l) => !l.toLowerCase().startsWith(`${k.toLowerCase()}:`));
    if (v !== null) lines.push(`${k}: ${v}`);
  }
  socket.write(`${lines.join('\r\n')}\r\n\r\n`);
  client.until = async (cond, ms = 1500) => { for (let i = 0; i < ms / 10 && !cond(); i++) await sleep(10); return cond(); };
  client.send = (opts) => socket.write(rawFrame(opts));
  return client;
}

// ---------------------------------------------------------------- unit tests

test('acceptKey matches the RFC 6455 example', () => {
  assert.equal(acceptKey('dGhlIHNhbXBsZSBub25jZQ=='), 's3pPLMBiTxaQ9kYGzzhZRbK+xOo=');
});

test('encodeFrame: short unmasked text frame', () => {
  assert.deepEqual([...encodeFrame({ opcode: 0x1, payload: Buffer.from('Hi') })], [0x81, 0x02, 0x48, 0x69]);
});

test('encodeFrame: masked frame matches the RFC example ("Hello")', () => {
  const key = Buffer.from([0x37, 0xfa, 0x21, 0x3d]);
  assert.deepEqual([...encodeFrame({ opcode: 0x1, payload: Buffer.from('Hello'), maskKey: key })], [0x81, 0x85, 0x37, 0xfa, 0x21, 0x3d, 0x7f, 0x9f, 0x4d, 0x51, 0x58]);
});

test('encodeFrame: uses the shortest length form', () => {
  const f125 = encodeFrame({ opcode: 0x2, payload: Buffer.alloc(125) });
  assert.equal(f125[1], 125);
  const f126 = encodeFrame({ opcode: 0x2, payload: Buffer.alloc(126) });
  assert.deepEqual([f126[1], f126.readUInt16BE(2), f126.length], [126, 126, 130]);
  const fBig = encodeFrame({ opcode: 0x2, payload: Buffer.alloc(70000) });
  assert.deepEqual([fBig[1], Number(fBig.readBigUInt64BE(2)), fBig.length], [127, 70000, 70010]);
  const edge = encodeFrame({ opcode: 0x2, payload: Buffer.alloc(65535) });
  assert.equal(edge[1], 126);
});

test('encodeFrame: fin flag and control opcodes', () => {
  assert.equal(encodeFrame({ fin: false, opcode: 0x1, payload: Buffer.from('a') })[0], 0x01);
  assert.equal(encodeFrame({ opcode: 0x9 })[0], 0x89);
  assert.equal(encodeFrame({ opcode: 0x8 }).length, 2);
});

test('FrameParser: decodes masked frames of every length form', () => {
  for (const size of [0, 1, 125, 126, 300, 65535, 65536, 100000]) {
    const payload = Buffer.alloc(size, 0x61);
    const parser = new FrameParser({ requireMask: true, maxPayload: 1 << 20 });
    const [frame] = parser.push(rawFrame({ opcode: 0x2, payload }));
    assert.equal(frame.opcode, 0x2, `size ${size}`);
    assert.equal(frame.fin, true);
    assert.ok(frame.payload.equals(payload), `size ${size}`);
  }
});

test('FrameParser: byte-at-a-time delivery and several frames per chunk', () => {
  const bytes = Buffer.concat([rawFrame({ opcode: 0x1, payload: Buffer.from('one') }), rawFrame({ opcode: 0x1, payload: Buffer.alloc(200, 0x62) }), rawFrame({ opcode: 0x9, payload: Buffer.from('p') })]);
  const slow = new FrameParser({ requireMask: true });
  const out = [];
  for (const b of bytes) out.push(...slow.push(Buffer.from([b])));
  assert.deepEqual(out.map((f) => f.opcode), [1, 1, 9]);
  const fast = new FrameParser({ requireMask: true }).push(bytes);
  assert.equal(fast.length, 3);
  assert.equal(fast[0].payload.toString(), 'one');
});

test('FrameParser: preserves fin=false and continuation frames', () => {
  const parser = new FrameParser({ requireMask: true });
  const frames = parser.push(Buffer.concat([rawFrame({ fin: false, opcode: 0x1, payload: Buffer.from('he') }), rawFrame({ opcode: 0x0, payload: Buffer.from('llo') })]));
  assert.deepEqual(frames.map((f) => [f.fin, f.opcode]), [[false, 1], [true, 0]]);
});

test('FrameParser: accepts unmasked frames only when requireMask is false', () => {
  const unmasked = rawFrame({ opcode: 0x1, payload: Buffer.from('x'), mask: null });
  assert.throws(() => new FrameParser({ requireMask: true }).push(unmasked), (e) => e instanceof ProtocolError && e.code === 1002);
  assert.equal(new FrameParser({ requireMask: false }).push(unmasked)[0].payload.toString(), 'x');
});

test('FrameParser: protocol violations', () => {
  const bad = {
    'RSV1 set': rawFrame({ rsv: 0x40, opcode: 0x1 }),
    'unknown opcode': rawFrame({ opcode: 0x3 }),
    'fragmented ping': rawFrame({ fin: false, opcode: 0x9 }),
    'oversized ping': rawFrame({ opcode: 0x9, payload: Buffer.alloc(126), lenForm: 16 }),
    'top bit of 64-bit length': Buffer.concat([Buffer.from([0x82, 0xff, 0x80, 0, 0, 0, 0, 0, 0, 0]), MASK]),
  };
  for (const [name, bytes] of Object.entries(bad)) {
    assert.throws(() => new FrameParser({ requireMask: true }).push(bytes), (e) => e instanceof ProtocolError && e.code === 1002, name);
  }
});

test('FrameParser: rejects oversized payloads from the header alone', () => {
  const parser = new FrameParser({ requireMask: true, maxPayload: 1000 });
  const header = Buffer.from([0x82, 0x80 | 126, 0x27, 0x10, ...MASK]); // announces 10000 bytes, sends none
  assert.throws(() => parser.push(header), (e) => e instanceof ProtocolError && e.code === 1009);
  const huge = Buffer.from([0x82, 0x80 | 127, 0, 0, 0, 1, 0, 0, 0, 0, ...MASK]);
  assert.throws(() => new FrameParser({ requireMask: true, maxPayload: 1000 }).push(huge), (e) => e.code === 1009);
});

// ---------------------------------------------------------------- handshake

test('handshake: valid upgrade gets 101 with the right accept key', async (t) => {
  let connected = 0;
  const port = await startHttp(t, (server) => createWebSocketServer({ server, onConnection: () => { connected++; } }));
  const c = open(port);
  await c.until(() => c.head);
  assert.match(c.head, /^HTTP\/1\.1 101 /);
  assert.match(c.head, /Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK\+xOo=/i);
  assert.match(c.head, /Upgrade: websocket/i);
  assert.equal(connected, 1);
  c.socket.destroy();
});

test('handshake: bad requests are rejected and the socket closed', async (t) => {
  const port = await startHttp(t, (server) => createWebSocketServer({ server, onConnection: () => assert.fail('must not connect') }));
  const cases = [
    [{ headers: { 'Sec-WebSocket-Key': null } }, 400],
    [{ key: 'short' }, 400],
    [{ key: Buffer.alloc(8).toString('base64') }, 400],
    [{ headers: { Upgrade: 'h2c' } }, 400],
    [{ headers: { 'Sec-WebSocket-Version': '8' } }, 426],
  ];
  for (const [options, status] of cases) {
    const c = open(port, options);
    await c.until(() => c.closed);
    assert.match(c.head ?? c.buffer.toString(), new RegExp(`^HTTP/1\\.1 ${status} `), JSON.stringify(options));
    assert.equal(c.closed, true);
  }
});

test('handshake: 426 advertises the supported version', async (t) => {
  const port = await startHttp(t, (server) => createWebSocketServer({ server, onConnection: () => {} }));
  const c = open(port, { headers: { 'Sec-WebSocket-Version': '12' } });
  await c.until(() => c.closed);
  assert.match(c.head, /Sec-WebSocket-Version: 13/i);
});

// ---------------------------------------------------------------- connections

function echoServer(t, options = {}) {
  const events = { closes: [] };
  return startHttp(t, (server) => createWebSocketServer({
    server,
    ...options,
    onConnection(conn) {
      events.conn = conn;
      conn.onMessage = (data, isBinary) => { events.last = { data, isBinary }; conn.send(data); };
      conn.onClose = (code, reason) => events.closes.push([code, reason]);
    },
  })).then((port) => ({ port, events }));
}

test('echo: text and binary messages keep their type', async (t) => {
  const { port } = await echoServer(t);
  const c = open(port);
  await c.until(() => c.head);
  c.send({ opcode: 0x1, payload: Buffer.from('héllo') });
  c.send({ opcode: 0x2, payload: Buffer.from([0, 1, 2, 255]) });
  await c.until(() => c.frames.length >= 2);
  assert.equal(c.frames[0].opcode, 0x1);
  assert.equal(c.frames[0].payload.toString(), 'héllo');
  assert.equal(c.frames[1].opcode, 0x2);
  assert.deepEqual([...c.frames[1].payload], [0, 1, 2, 255]);
  c.socket.destroy();
});

test('server frames are never masked', async (t) => {
  const { port } = await echoServer(t);
  const c = open(port);
  await c.until(() => c.head);
  c.send({ opcode: 0x1, payload: Buffer.from('x') });
  await c.until(() => c.frames.length >= 1);
  c.socket.destroy();
  // The raw client parser above assumes unmasked frames; a masked reply would have produced garbage lengths.
  assert.equal(c.frames[0].payload.toString(), 'x');
});

test('fragmented messages are reassembled, with a ping in the middle', async (t) => {
  const { port, events } = await echoServer(t);
  const c = open(port);
  await c.until(() => c.head);
  c.send({ fin: false, opcode: 0x1, payload: Buffer.from('Hel') });
  c.send({ opcode: 0x9, payload: Buffer.from('mid') });
  c.send({ fin: false, opcode: 0x0, payload: Buffer.from('lo ') });
  c.send({ opcode: 0x0, payload: Buffer.from('world') });
  await c.until(() => c.frames.some((f) => f.opcode === 0x1));
  assert.equal(events.last.data, 'Hello world');
  const pong = c.frames.find((f) => f.opcode === 0xa);
  assert.equal(pong.payload.toString(), 'mid');
  c.socket.destroy();
});

test('ping is answered with a pong with the same payload; pongs are ignored', async (t) => {
  const { port } = await echoServer(t);
  const c = open(port);
  await c.until(() => c.head);
  c.send({ opcode: 0xa, payload: Buffer.from('unsolicited') });
  c.send({ opcode: 0x9, payload: Buffer.from('abc') });
  await c.until(() => c.frames.length >= 1);
  assert.deepEqual(c.frames.map((f) => [f.opcode, f.payload.toString()]), [[0xa, 'abc']]);
  c.socket.destroy();
});

test('conn.ping sends a ping frame', async (t) => {
  const { port, events } = await echoServer(t);
  const c = open(port);
  await c.until(() => c.head && events.conn);
  events.conn.ping(Buffer.from('hb'));
  await c.until(() => c.frames.length >= 1);
  assert.deepEqual([c.frames[0].opcode, c.frames[0].payload.toString()], [0x9, 'hb']);
  c.socket.destroy();
});

test('close handshake from the client: server echoes the code and calls onClose once', async (t) => {
  const { port, events } = await echoServer(t);
  const c = open(port);
  await c.until(() => c.head);
  const payload = Buffer.concat([Buffer.from([0x03, 0xe9]), Buffer.from('bye')]); // 1001
  c.send({ opcode: 0x8, payload });
  await c.until(() => c.closed);
  const close = c.frames.find((f) => f.opcode === 0x8);
  assert.equal(close.payload.readUInt16BE(0), 1001);
  assert.deepEqual(events.closes, [[1001, 'bye']]);
});

test('server-initiated close sends a close frame, then ends once the peer answers', async (t) => {
  const { port, events } = await echoServer(t);
  const c = open(port);
  await c.until(() => c.head && events.conn);
  events.conn.close(1000, 'done');
  await c.until(() => c.frames.some((f) => f.opcode === 0x8));
  const frame = c.frames.find((f) => f.opcode === 0x8);
  assert.equal(frame.payload.readUInt16BE(0), 1000);
  assert.equal(frame.payload.subarray(2).toString(), 'done');
  c.send({ opcode: 0x8, payload: frame.payload.subarray(0, 2) });
  await c.until(() => c.closed);
  assert.equal(events.closes.length, 1);
  assert.equal(events.closes[0][0], 1000);
});

test('abrupt TCP close reports 1006', async (t) => {
  const { port, events } = await echoServer(t);
  const c = open(port);
  await c.until(() => c.head);
  c.socket.destroy();
  await sleep(100);
  assert.deepEqual(events.closes.map((x) => x[0]), [1006]);
});

test('invalid UTF-8 in a text message closes with 1007', async (t) => {
  const { port, events } = await echoServer(t);
  const c = open(port);
  await c.until(() => c.head);
  c.send({ opcode: 0x1, payload: Buffer.from([0xff, 0xfe, 0xfd]) });
  await c.until(() => c.frames.some((f) => f.opcode === 0x8));
  assert.equal(c.frames.find((f) => f.opcode === 0x8).payload.readUInt16BE(0), 1007);
  await c.until(() => c.closed);
  assert.equal(events.closes[0][0], 1007);
});

test('protocol errors (unmasked client frame) close with 1002', async (t) => {
  const { port, events } = await echoServer(t);
  const c = open(port);
  await c.until(() => c.head);
  c.send({ opcode: 0x1, payload: Buffer.from('x'), mask: null });
  await c.until(() => c.frames.some((f) => f.opcode === 0x8));
  assert.equal(c.frames.find((f) => f.opcode === 0x8).payload.readUInt16BE(0), 1002);
  await c.until(() => c.closed);
  assert.equal(events.closes.length, 1);
});

test('messages above maxPayload close with 1009', async (t) => {
  const { port } = await echoServer(t, { maxPayload: 100 });
  const c = open(port);
  await c.until(() => c.head);
  c.send({ opcode: 0x2, payload: Buffer.alloc(500) });
  await c.until(() => c.frames.some((f) => f.opcode === 0x8));
  assert.equal(c.frames.find((f) => f.opcode === 0x8).payload.readUInt16BE(0), 1009);
});

test('fragments that add up beyond maxPayload close with 1009', async (t) => {
  const { port } = await echoServer(t, { maxPayload: 100 });
  const c = open(port);
  await c.until(() => c.head);
  c.send({ fin: false, opcode: 0x2, payload: Buffer.alloc(60) });
  c.send({ fin: false, opcode: 0x0, payload: Buffer.alloc(60) });
  await c.until(() => c.frames.some((f) => f.opcode === 0x8));
  assert.equal(c.frames.find((f) => f.opcode === 0x8).payload.readUInt16BE(0), 1009);
});

test('a continuation frame without a start is a protocol error', async (t) => {
  const { port } = await echoServer(t);
  const c = open(port);
  await c.until(() => c.head);
  c.send({ opcode: 0x0, payload: Buffer.from('x') });
  await c.until(() => c.frames.some((f) => f.opcode === 0x8));
  assert.equal(c.frames.find((f) => f.opcode === 0x8).payload.readUInt16BE(0), 1002);
});

test('large messages round-trip (64-bit length form)', async (t) => {
  const { port } = await echoServer(t);
  const c = open(port);
  await c.until(() => c.head);
  const big = Buffer.alloc(200_000, 0x41);
  c.send({ opcode: 0x2, payload: big });
  await c.until(() => c.frames.length >= 1, 3000);
  assert.equal(c.frames[0].payload.length, 200_000);
});

// ---------------------------------------------------------------- chat with a real client

async function chatClient(port, name, room = 'lobby') {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/`);
  const inbox = [];
  ws.addEventListener('message', (e) => inbox.push(JSON.parse(e.data)));
  await new Promise((resolve, reject) => { ws.addEventListener('open', resolve); ws.addEventListener('error', reject); });
  const api = {
    ws, inbox,
    send: (obj) => ws.send(JSON.stringify(obj)),
    wait: async (pred, ms = 1500) => { for (let i = 0; i < ms / 10; i++) { const hit = inbox.find(pred); if (hit) return hit; await sleep(10); } throw new Error(`timeout waiting for message; inbox=${JSON.stringify(inbox)}`); },
  };
  if (name) api.send({ type: 'join', room, name });
  return api;
}

test('chat: the built-in WebSocket client can join, talk and see others', async (t) => {
  const port = await startHttp(t, (server) => attachChat(server));
  const ann = await chatClient(port, 'ann');
  t.after(() => ann.ws.close());
  const joined = await ann.wait((m) => m.type === 'joined');
  assert.deepEqual(joined, { type: 'joined', room: 'lobby', members: ['ann'] });

  const bo = await chatClient(port, 'bo');
  t.after(() => bo.ws.close());
  assert.deepEqual((await bo.wait((m) => m.type === 'joined')).members.sort(), ['ann', 'bo']);
  assert.deepEqual(await ann.wait((m) => m.type === 'joined-notice'), { type: 'joined-notice', name: 'bo' });

  bo.send({ type: 'say', text: 'hello ann' });
  const expected = { type: 'message', room: 'lobby', from: 'bo', text: 'hello ann' };
  assert.deepEqual(await ann.wait((m) => m.type === 'message'), expected);
  assert.deepEqual(await bo.wait((m) => m.type === 'message'), expected);
});

test('chat: rooms are isolated and leaving is announced', async (t) => {
  const port = await startHttp(t, (server) => attachChat(server));
  const a = await chatClient(port, 'ann', 'r1');
  const b = await chatClient(port, 'bo', 'r1');
  const c = await chatClient(port, 'cy', 'r2');
  t.after(() => { a.ws.close(); c.ws.close(); });
  await Promise.all([a, b, c].map((x) => x.wait((m) => m.type === 'joined')));
  a.send({ type: 'say', text: 'only r1' });
  await b.wait((m) => m.type === 'message');
  await sleep(50);
  assert.equal(c.inbox.some((m) => m.type === 'message'), false);
  b.ws.close();
  assert.deepEqual(await a.wait((m) => m.type === 'left'), { type: 'left', name: 'bo' });
});

test('chat: validation errors keep the connection usable', async (t) => {
  const port = await startHttp(t, (server) => attachChat(server));
  const a = await chatClient(port, 'ann');
  const b = await chatClient(port, null);
  t.after(() => { a.ws.close(); b.ws.close(); });
  await a.wait((m) => m.type === 'joined');

  b.ws.send('{not json');
  await b.wait((m) => m.type === 'error');
  b.send({ type: 'say', text: 'too early' });
  await b.wait((m) => m.type === 'error' && /join/.test(m.message));
  b.send({ type: 'join', room: 'lobby', name: 'ann' });
  await b.wait((m) => m.type === 'error' && /taken/.test(m.message));
  b.send({ type: 'join', room: 'lobby', name: 'bo' });
  await b.wait((m) => m.type === 'joined');
  b.send({ type: 'join', room: 'other', name: 'bo2' });
  await b.wait((m) => m.type === 'error' && /already/.test(m.message));
  b.send({ type: 'say', text: 'x'.repeat(501) });
  await b.wait((m) => m.type === 'error' && /500/.test(m.message));
  b.send({ type: 'say', text: 'still works' });
  await b.wait((m) => m.type === 'message');
  assert.equal(b.ws.readyState, WebSocket.OPEN);
});
