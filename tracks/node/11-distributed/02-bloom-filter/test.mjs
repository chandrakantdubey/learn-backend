import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { optimalParams, createBloom } = await load(import.meta.url);

test('optimalParams follows the standard formulas', () => {
  assert.deepEqual(optimalParams(1000, 0.01), { bits: 9586, hashes: 7 });
  assert.deepEqual(optimalParams(100, 0.1), { bits: 480, hashes: 4 });
});

test('never a false negative', () => {
  const { bits, hashes } = optimalParams(2000, 0.01);
  const bloom = createBloom({ bits, hashes });
  for (let i = 0; i < 2000; i++) bloom.add(`user-${i}`);
  for (let i = 0; i < 2000; i++) assert.equal(bloom.has(`user-${i}`), true);
});

test('false positive rate stays near the target', () => {
  const { bits, hashes } = optimalParams(2000, 0.01);
  const bloom = createBloom({ bits, hashes });
  for (let i = 0; i < 2000; i++) bloom.add(`user-${i}`);
  let fp = 0;
  for (let i = 0; i < 10000; i++) if (bloom.has(`other-${i}`)) fp++;
  assert.ok(fp / 10000 < 0.02, `false positive rate ${fp / 10000}`);
});

test('an empty filter has nothing', () => {
  const bloom = createBloom({ bits: 1000, hashes: 3 });
  assert.equal(bloom.has('a'), false);
  assert.equal(bloom.bitsSet, 0);
});

test('bitsSet counts distinct bits and re-adding changes nothing', () => {
  const bloom = createBloom({ bits: 10000, hashes: 4 });
  bloom.add('x');
  const once = bloom.bitsSet;
  assert.ok(once >= 1 && once <= 4);
  bloom.add('x');
  assert.equal(bloom.bitsSet, once);
});
