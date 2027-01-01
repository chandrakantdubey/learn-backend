import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { cosineSimilarity, createIndex } = await load(import.meta.url);

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test('cosine similarity of identical, orthogonal and opposite vectors', () => {
  close(cosineSimilarity([1, 2, 3], [1, 2, 3]), 1);
  close(cosineSimilarity([1, 0], [0, 1]), 0);
  close(cosineSimilarity([1, 1], [-1, -1]), -1);
});

test('cosine similarity ignores length and handles zero vectors', () => {
  close(cosineSimilarity([1, 2], [10, 20]), 1);
  assert.equal(cosineSimilarity([0, 0], [1, 2]), 0);
  assert.equal(cosineSimilarity([0, 0], [0, 0]), 0);
});

test('mismatched lengths throw RangeError', () => {
  assert.throws(() => cosineSimilarity([1], [1, 2]), RangeError);
});

function sample() {
  const index = createIndex(2);
  index.add('east', [1, 0], { lang: 'en', tenant: 'a' });
  index.add('north', [0, 1], { lang: 'fr', tenant: 'a' });
  index.add('northeast', [1, 1], { lang: 'en', tenant: 'b' });
  index.add('west', [-1, 0], { lang: 'en', tenant: 'b' });
  return index;
}

test('search returns the nearest vectors best first', () => {
  const hits = sample().search([1, 0.1], 2);
  assert.deepEqual(hits.map((h) => h.id), ['east', 'northeast']);
  assert.ok(hits[0].score > hits[1].score);
  assert.deepEqual(hits[0].metadata, { lang: 'en', tenant: 'a' });
});

test('ties are broken by id', () => {
  const index = createIndex(2);
  index.add('b', [1, 0]);
  index.add('a', [2, 0]);
  index.add('c', [3, 0]);
  assert.deepEqual(index.search([1, 0], 3).map((h) => h.id), ['a', 'b', 'c']);
});

test('filters are applied before ranking so k results still come back', () => {
  const hits = sample().search([1, 0], 2, { filter: (m) => m.tenant === 'b' });
  assert.deepEqual(hits.map((h) => h.id), ['northeast', 'west']);
});

test('add replaces, remove removes, k bounds', () => {
  const index = sample();
  index.add('east', [0, 1], {});
  assert.equal(index.size, 4);
  assert.deepEqual(index.search([0, 1], 1).map((h) => h.id), ['east']);
  assert.equal(index.remove('east'), true);
  assert.equal(index.remove('east'), false);
  assert.deepEqual(index.search([1, 0], 0), []);
  assert.equal(index.search([1, 0], 100).length, 3);
});

test('dimension checks and defensive copies', () => {
  const index = createIndex(2);
  assert.throws(() => index.add('x', [1, 2, 3]), RangeError);
  assert.throws(() => index.search([1], 1), RangeError);
  const v = [1, 0];
  index.add('x', v);
  v[0] = -1;
  assert.equal(index.search([1, 0], 1)[0].score, 1);
});
