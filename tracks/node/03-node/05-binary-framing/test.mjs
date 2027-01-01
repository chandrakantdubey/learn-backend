import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { load } from '../../../../tools/load.mjs';
const { encodeFrame, FrameDecoder } = await load(import.meta.url);

test('encodeFrame writes a 4-byte big-endian length then the payload', () => {
  const f = encodeFrame('hi');
  assert.deepEqual([...f], [0, 0, 0, 2, 0x68, 0x69]);
  assert.deepEqual([...encodeFrame(Buffer.alloc(0))], [0, 0, 0, 0]);
});

test('length counts bytes, not characters', () => {
  const f = encodeFrame('€');
  assert.equal(f.readUInt32BE(0), 3);
  assert.equal(f.length, 7);
});

test('decodes one whole frame', () => {
  const d = new FrameDecoder();
  const out = d.push(encodeFrame('hello'));
  assert.equal(out.length, 1);
  assert.equal(out[0].toString(), 'hello');
  assert.equal(d.pending, 0);
});

test('decodes several frames from one chunk', () => {
  const d = new FrameDecoder();
  const out = d.push(Buffer.concat([encodeFrame('a'), encodeFrame('bb'), encodeFrame('')]));
  assert.deepEqual(out.map(String), ['a', 'bb', '']);
});

test('reassembles a frame delivered one byte at a time', () => {
  const d = new FrameDecoder();
  const bytes = encodeFrame('slow');
  const out = [];
  for (const b of bytes) out.push(...d.push(Buffer.from([b])));
  assert.deepEqual(out.map(String), ['slow']);
});

test('buffers a partial header and a partial payload', () => {
  const d = new FrameDecoder();
  const bytes = Buffer.concat([encodeFrame('abc'), encodeFrame('def')]);
  assert.deepEqual(d.push(bytes.subarray(0, 2)), []);
  assert.equal(d.pending, 2);
  assert.deepEqual(d.push(bytes.subarray(2, 9)).map(String), ['abc']);
  assert.equal(d.pending, 2);
  assert.deepEqual(d.push(bytes.subarray(9)).map(String), ['def']);
  assert.equal(d.pending, 0);
});

test('rejects an oversized announced length before the payload arrives', () => {
  const d = new FrameDecoder({ maxFrameBytes: 16 });
  const header = Buffer.alloc(4);
  header.writeUInt32BE(1_000_000, 0);
  assert.throws(() => d.push(header), (e) => e.code === 'EFRAMETOOBIG');
});

test('emitted payloads do not alias the internal buffer', () => {
  const d = new FrameDecoder();
  const [a] = d.push(encodeFrame('abc'));
  a[0] = 0x7a;
  const [b] = d.push(encodeFrame('abc'));
  assert.equal(b.toString(), 'abc');
});

test('works over a real TCP socket regardless of segmentation', async (t) => {
  const messages = ['one', 'two', 'three'];
  const received = [];
  const failures = [];
  const server = net.createServer((socket) => {
    const d = new FrameDecoder();
    socket.on('data', (chunk) => {
      try { received.push(...d.push(chunk).map(String)); } catch (err) { failures.push(err); socket.destroy(); }
    });
    socket.on('end', () => socket.end());
  });
  t.after(() => server.close());
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const client = net.connect(server.address().port, '127.0.0.1');
  client.on('error', () => {});
  client.setNoDelay(true);
  const all = Buffer.concat(messages.map(encodeFrame));
  for (let i = 0; i < all.length; i += 3) {
    client.write(all.subarray(i, i + 3));
    await new Promise((r) => setTimeout(r, 1));
  }
  client.end();
  await new Promise((r) => client.on('close', r));
  server.close();
  assert.deepEqual(failures, []);
  assert.deepEqual(received, messages);
});
