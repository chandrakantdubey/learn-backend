import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { load } from '../../../../tools/load.mjs';
const { lines, countBytes, toUpperCase, collect } = await load(import.meta.url);

const from = (...chunks) => Readable.from(chunks, { objectMode: false });
const gather = async (it) => { const out = []; for await (const x of it) out.push(x); return out; };

test('lines splits across chunk boundaries', async () => {
  assert.deepEqual(await gather(lines(from('ab', 'c\nde', 'f\n', 'g'))), ['abc', 'def', 'g']);
});

test('lines handles CRLF, blank lines and no trailing newline', async () => {
  assert.deepEqual(await gather(lines(from('a\r\n\r\nb\n'))), ['a', '', 'b']);
  assert.deepEqual(await gather(lines(from(''))), []);
  assert.deepEqual(await gather(lines(from('\n'))), ['']);
});

test('lines decodes multibyte characters split between chunks', async () => {
  const euro = Buffer.from('€\n');
  const parts = [euro.subarray(0, 1), euro.subarray(1, 2), euro.subarray(2)];
  assert.deepEqual(await gather(lines(Readable.from(parts, { objectMode: false }))), ['€']);
});

test('lines is lazy: it does not read the whole stream first', async () => {
  let pulled = 0;
  const src = Readable.from((async function* () { for (let i = 0; i < 1000; i++) { pulled++; yield `${i}\n`; } })());
  const it = lines(src);
  await it.next();
  assert.ok(pulled < 100, `pulled ${pulled} chunks for one line`);
  await it.return();
  src.destroy();
});

test('countBytes passes data through and counts bytes, not characters', async () => {
  const counter = countBytes();
  const chunks = [];
  await pipeline(from('héllo', ' wörld'), counter, async function (source) { for await (const c of source) chunks.push(Buffer.from(c)); });
  assert.equal(Buffer.concat(chunks).toString(), 'héllo wörld');
  assert.equal(counter.bytes, Buffer.byteLength('héllo wörld'));
});

test('toUpperCase keeps multibyte characters intact across chunks', async () => {
  const src = Buffer.from('straße é');
  const parts = [src.subarray(0, 6), src.subarray(6, 7), src.subarray(7)];
  const out = (await gather(toUpperCase(Readable.from(parts, { objectMode: false })))).join('');
  assert.equal(out, 'STRASSE É');
});

test('collect returns a Buffer of everything', async () => {
  const buf = await collect(from('ab', 'cd'), 10);
  assert.ok(Buffer.isBuffer(buf));
  assert.equal(buf.toString(), 'abcd');
});

test('collect aborts with ETOOBIG and destroys the source', async () => {
  const src = Readable.from((async function* () { for (let i = 0; i < 100; i++) yield Buffer.alloc(10); })(), { objectMode: false });
  await assert.rejects(collect(src, 25), (e) => e.code === 'ETOOBIG');
  assert.equal(src.destroyed, true);
});
