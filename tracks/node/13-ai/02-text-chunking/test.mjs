import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { chunkText } = await load(import.meta.url);

const words = (n) => Array.from({ length: n }, (_, i) => `w${i}`).join(' ');

test('splits into chunks of at most size words', () => {
  const chunks = chunkText(words(10), { size: 4 });
  assert.deepEqual(chunks, [
    { text: 'w0 w1 w2 w3', start: 0, end: 4 },
    { text: 'w4 w5 w6 w7', start: 4, end: 8 },
    { text: 'w8 w9', start: 8, end: 10 },
  ]);
});

test('overlap repeats words from the previous chunk', () => {
  const chunks = chunkText(words(10), { size: 4, overlap: 2 });
  assert.deepEqual(chunks.map((c) => [c.start, c.end]), [[0, 4], [2, 6], [4, 8], [6, 10]]);
  assert.equal(chunks[1].text, 'w2 w3 w4 w5');
});

test('the last chunk is not a pure repeat of the previous tail', () => {
  const chunks = chunkText(words(8), { size: 4, overlap: 2 });
  assert.deepEqual(chunks.map((c) => [c.start, c.end]), [[0, 4], [2, 6], [4, 8]]);
});

test('short and empty input', () => {
  assert.deepEqual(chunkText('', { size: 3 }), []);
  assert.deepEqual(chunkText('  \n\t ', { size: 3 }), []);
  assert.deepEqual(chunkText('one two', { size: 5, overlap: 1 }), [{ text: 'one two', start: 0, end: 2 }]);
  assert.deepEqual(chunkText(words(4), { size: 4 }).length, 1);
});

test('whitespace is normalized', () => {
  assert.equal(chunkText('a   b\n\nc\td', { size: 10 })[0].text, 'a b c d');
});

test('every word is covered by at least one chunk', () => {
  for (const [n, size, overlap] of [[37, 5, 0], [37, 5, 4], [100, 7, 3], [1, 1, 0]]) {
    const covered = new Set();
    for (const c of chunkText(words(n), { size, overlap })) for (let i = c.start; i < c.end; i++) covered.add(i);
    assert.equal(covered.size, n, `${n}/${size}/${overlap}`);
  }
});

test('invalid options throw RangeError', () => {
  for (const options of [{ size: 0 }, { size: 2.5 }, { size: 4, overlap: 4 }, { size: 4, overlap: -1 }, {}]) {
    assert.throws(() => chunkText('a b c', options), RangeError, JSON.stringify(options));
  }
});
