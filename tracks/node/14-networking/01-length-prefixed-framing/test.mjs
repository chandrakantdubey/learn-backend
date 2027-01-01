import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { load } from '../../../../tools/load.mjs';
const { DEFAULT_MAX_FRAME_SIZE, FrameTooLargeError, TruncatedFrameError, encodeFrame, createFrameDecoder, startEchoServer, sendFrames } =
  await load(import.meta.url);

const frame = (...bytes) => Buffer.from(bytes);
const text = (s) => Buffer.from(s, 'utf8');

test('default limit is 1 MiB', () => {
  assert.equal(DEFAULT_MAX_FRAME_SIZE, 1048576);
});

test('encodeFrame writes a 4-byte big-endian length before the payload', () => {
  assert.deepEqual(encodeFrame(text('hi')), frame(0, 0, 0, 2, 0x68, 0x69));
  assert.deepEqual(encodeFrame(Buffer.alloc(0)), frame(0, 0, 0, 0));
  const big = encodeFrame(Buffer.alloc(300), { maxFrameSize: 1000 });
  assert.deepEqual(big.subarray(0, 4), frame(0, 0, 1, 44));
  assert.equal(big.length, 304);
});

test('encodeFrame accepts a Uint8Array and returns a Buffer', () => {
  const out = encodeFrame(new Uint8Array([1, 2, 3]));
  assert.ok(Buffer.isBuffer(out));
  assert.deepEqual(out, frame(0, 0, 0, 3, 1, 2, 3));
});

test('encodeFrame allows exactly maxFrameSize and rejects one more byte', () => {
  assert.equal(encodeFrame(Buffer.alloc(8), { maxFrameSize: 8 }).length, 12);
  assert.throws(() => encodeFrame(Buffer.alloc(9), { maxFrameSize: 8 }), (e) => e instanceof FrameTooLargeError && e.code === 'FRAME_TOO_LARGE');
});

test('encodeFrame rejects a payload that is not bytes', () => {
  assert.throws(() => encodeFrame('text'), TypeError);
});

test('decoder returns one frame per complete frame in a single chunk', () => {
  const d = createFrameDecoder();
  const frames = d.push(encodeFrame(text('one')));
  assert.deepEqual(frames, [text('one')]);
  assert.equal(d.pending, 0);
});

test('decoder returns several frames from one chunk, in order, including empty ones', () => {
  const d = createFrameDecoder();
  const chunk = Buffer.concat([encodeFrame(text('a')), encodeFrame(Buffer.alloc(0)), encodeFrame(text('ccc'))]);
  assert.deepEqual(d.push(chunk), [text('a'), Buffer.alloc(0), text('ccc')]);
});

test('decoder returns an empty array until a frame is complete', () => {
  const d = createFrameDecoder();
  const wire = encodeFrame(text('hello'));
  assert.deepEqual(d.push(wire.subarray(0, 2)), []);
  assert.equal(d.pending, 2);
  assert.deepEqual(d.push(wire.subarray(2, 6)), []);
  assert.equal(d.pending, 6);
  assert.deepEqual(d.push(wire.subarray(6)), [text('hello')]);
  assert.equal(d.pending, 0);
});

test('decoder gives the same frames for every possible split of the stream', () => {
  const payloads = [text('alpha'), Buffer.alloc(0), Buffer.alloc(40, 7), text('z')];
  const wire = Buffer.concat(payloads.map((p) => encodeFrame(p)));
  for (let cut = 0; cut <= wire.length; cut++) {
    const d = createFrameDecoder();
    const got = [...d.push(wire.subarray(0, cut)), ...d.push(wire.subarray(cut))];
    assert.deepEqual(got, payloads, `split at ${cut}`);
    d.end();
  }
});

test('decoder handles the stream one byte at a time', () => {
  const payloads = [text('one'), text('two'), Buffer.alloc(0), text('three')];
  const wire = Buffer.concat(payloads.map((p) => encodeFrame(p)));
  const d = createFrameDecoder();
  const got = [];
  for (const byte of wire) got.push(...d.push(Buffer.from([byte])));
  assert.deepEqual(got, payloads);
  assert.equal(d.pending, 0);
});

test('a chunk may end in the middle of the next frame header', () => {
  const d = createFrameDecoder();
  const wire = Buffer.concat([encodeFrame(text('ab')), encodeFrame(text('cd'))]);
  assert.deepEqual(d.push(wire.subarray(0, 8)), [text('ab')]);
  assert.equal(d.pending, 2);
  assert.deepEqual(d.push(wire.subarray(8)), [text('cd')]);
});

test('returned frames do not change when the caller reuses the input buffer', () => {
  const d = createFrameDecoder();
  const chunk = encodeFrame(text('stable'));
  const [out] = d.push(chunk);
  chunk.fill(0);
  assert.deepEqual(out, text('stable'));
});

test('an oversized length is rejected as soon as the header is complete', () => {
  const d = createFrameDecoder({ maxFrameSize: 16 });
  assert.deepEqual(d.push(frame(0, 0, 0)), []);
  assert.throws(() => d.push(frame(17)), (e) => e instanceof FrameTooLargeError && e.code === 'FRAME_TOO_LARGE');
});

test('a frame of exactly maxFrameSize is accepted', () => {
  const d = createFrameDecoder({ maxFrameSize: 16 });
  assert.deepEqual(d.push(encodeFrame(Buffer.alloc(16, 1), { maxFrameSize: 16 })), [Buffer.alloc(16, 1)]);
});

test('a huge claimed length (4 GiB - 1) is rejected without buffering', () => {
  const d = createFrameDecoder();
  assert.throws(() => d.push(frame(0xff, 0xff, 0xff, 0xff)), FrameTooLargeError);
});

test('frames completed before the oversized header are attached to the error', () => {
  const d = createFrameDecoder({ maxFrameSize: 16 });
  const chunk = Buffer.concat([encodeFrame(text('ok')), frame(0, 0, 1, 0)]);
  try {
    d.push(chunk);
    assert.fail('expected an error');
  } catch (e) {
    assert.ok(e instanceof FrameTooLargeError);
    assert.deepEqual(e.frames, [text('ok')]);
  }
});

test('after an error the decoder stays failed', () => {
  const d = createFrameDecoder({ maxFrameSize: 4 });
  assert.throws(() => d.push(frame(0, 0, 0, 5)), FrameTooLargeError);
  assert.throws(() => d.push(encodeFrame(text('ok'))), FrameTooLargeError);
  assert.throws(() => d.end(), FrameTooLargeError);
});

test('end() passes on a frame boundary and throws inside a frame', () => {
  const d = createFrameDecoder();
  d.push(encodeFrame(text('done')));
  d.end();
  const e = createFrameDecoder();
  e.push(encodeFrame(text('cut')).subarray(0, 5));
  assert.throws(() => e.end(), (err) => err instanceof TruncatedFrameError && err.code === 'FRAME_TRUNCATED');
  const h = createFrameDecoder();
  h.push(frame(0, 0));
  assert.throws(() => h.end(), TruncatedFrameError);
});

// ---- real TCP ----

const servers = [];
const sockets = new Set();
after(async () => {
  for (const s of sockets) s.destroy();
  await Promise.all(servers.map((s) => s.close()));
});

async function echo(options) {
  const server = await startEchoServer(options);
  servers.push(server);
  return server;
}

function rawConnect(port) {
  const socket = net.connect({ host: '127.0.0.1', port });
  sockets.add(socket);
  socket.setTimeout(3000, () => socket.destroy(new Error('timeout')));
  return socket;
}

// Reads exactly `count` bytes, or fewer if the connection closes first.
function readBytes(socket, count) {
  return new Promise((resolve, reject) => {
    const parts = [];
    let have = 0;
    const done = () => { cleanup(); resolve(Buffer.concat(parts)); };
    const onData = (c) => { parts.push(c); have += c.length; if (have >= count) done(); };
    const onClose = () => done();
    const onError = (e) => { cleanup(); reject(e); };
    const cleanup = () => { socket.off('data', onData); socket.off('close', onClose); socket.off('error', onError); };
    socket.on('data', onData); socket.on('close', onClose); socket.on('error', onError);
  });
}

test('startEchoServer listens on a port chosen by the OS', async () => {
  const server = await echo();
  assert.equal(typeof server.port, 'number');
  assert.ok(server.port > 0);
});

test('sendFrames gets every frame back in order over TCP', async () => {
  const server = await echo();
  const payloads = [text('first'), Buffer.alloc(0), Buffer.alloc(100_000, 9), text('last')];
  const replies = await sendFrames({ port: server.port }, payloads);
  assert.deepEqual(replies, payloads);
});

test('sendFrames with no payloads resolves to an empty array', async () => {
  const server = await echo();
  assert.deepEqual(await sendFrames({ port: server.port }, []), []);
});

test('sendFrames rejects an oversized payload before connecting to anything', async () => {
  const server = await echo();
  await assert.rejects(sendFrames({ port: server.port, maxFrameSize: 4 }, [text('too long')]), FrameTooLargeError);
});

test('the server reassembles a frame written one byte at a time', async () => {
  const server = await echo();
  const socket = rawConnect(server.port);
  const wire = encodeFrame(text('dribble'));
  for (const byte of wire) {
    socket.write(Buffer.from([byte]));
    await new Promise((r) => setTimeout(r, 1));
  }
  const reply = await readBytes(socket, wire.length);
  assert.deepEqual(reply, wire);
});

test('the server answers two frames sent in one write, and a frame split across writes', async () => {
  const server = await echo();
  const socket = rawConnect(server.port);
  const a = encodeFrame(text('aa'));
  const b = encodeFrame(text('bbbb'));
  const c = encodeFrame(text('c'));
  const wire = Buffer.concat([a, b, c]);
  socket.write(wire.subarray(0, a.length + b.length));
  socket.write(wire.subarray(a.length + b.length, wire.length - 1));
  socket.write(wire.subarray(wire.length - 1));
  assert.deepEqual(await readBytes(socket, wire.length), wire);
});

test('the server serves several connections at once', async () => {
  const server = await echo();
  const results = await Promise.all(
    [1, 2, 3, 4, 5].map((n) => sendFrames({ port: server.port }, [text(`client-${n}`), text(`again-${n}`)])),
  );
  results.forEach((replies, i) => assert.deepEqual(replies, [text(`client-${i + 1}`), text(`again-${i + 1}`)]));
});

test('the server closes a connection that announces an oversized frame', async () => {
  const server = await echo({ maxFrameSize: 8 });
  const socket = rawConnect(server.port);
  socket.write(Buffer.concat([encodeFrame(text('ok')), frame(0, 0, 0, 9)]));
  const reply = await readBytes(socket, 1000);
  assert.deepEqual(reply, encodeFrame(text('ok')), 'frames before the bad header are echoed, then the connection closes');
  // The server is still alive for other clients.
  assert.deepEqual(await sendFrames({ port: server.port, maxFrameSize: 8 }, [text('hi')]), [text('hi')]);
});

test('sendFrames rejects when the server drops the connection early', async () => {
  const server = await echo({ maxFrameSize: 8 });
  await assert.rejects(sendFrames({ port: server.port, maxFrameSize: 64 }, [text('this frame is over the server limit')]));
});

test('close() stops the server and drops open connections', async () => {
  const server = await startEchoServer();
  const socket = rawConnect(server.port);
  await new Promise((r) => socket.once('connect', r));
  const closed = new Promise((r) => socket.once('close', r));
  await server.close();
  await closed;
  await assert.rejects(sendFrames({ port: server.port }, [text('x')]));
});
