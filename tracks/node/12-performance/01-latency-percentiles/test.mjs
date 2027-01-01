import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { percentile, createHistogram, correctOmission } = await load(import.meta.url);

test('percentile uses nearest rank', () => {
  const v = Array.from({ length: 100 }, (_, i) => i + 1);
  assert.equal(percentile(v, 50), 50);
  assert.equal(percentile(v, 95), 95);
  assert.equal(percentile(v, 99), 99);
  assert.equal(percentile(v, 100), 100);
  assert.equal(percentile(v, 0), 1);
  assert.equal(percentile([], 50), undefined);
  assert.equal(percentile([7], 99), 7);
  assert.equal(percentile([1, 2, 3, 4], 50), 2);
});

test('histogram percentiles are within the bucket error of the exact answer', () => {
  const h = createHistogram({ base: 1.1 });
  const values = Array.from({ length: 1000 }, (_, i) => 5 + i * 2);
  for (const x of values) h.record(x);
  assert.equal(h.count, 1000);
  for (const p of [50, 90, 99]) {
    const exact = percentile(values, p);
    const approx = h.percentile(p);
    assert.ok(approx >= exact && approx <= exact * 1.1 + 1e-9, `p${p}: ${approx} vs ${exact}`);
  }
});

test('histogram buckets and tiny values', () => {
  const h = createHistogram({ base: 2 });
  for (const v of [0.5, 1, 3, 4, 5]) h.record(v);
  assert.deepEqual(h.buckets, { 0: 2, 2: 2, 3: 1 });
  assert.equal(h.percentile(100), 8);
  assert.equal(createHistogram().percentile(50), undefined);
});

test('merging histograms combines counts, unlike averaging percentiles', () => {
  const a = createHistogram({ base: 2 });
  const b = createHistogram({ base: 2 });
  for (let i = 0; i < 99; i++) a.record(10);
  b.record(1000);
  const p99a = a.percentile(99);
  a.merge(b);
  assert.equal(a.count, 100);
  assert.equal(a.percentile(99), p99a);
  assert.equal(a.percentile(100), 1024);
});

test('correctOmission fills in the requests that were not sent during a stall', () => {
  assert.deepEqual(correctOmission([10, 10], 10), [10, 10]);
  assert.deepEqual(correctOmission([35], 10), [35, 25, 15]);
  assert.deepEqual(correctOmission([5, 40], 10), [5, 40, 30, 20, 10]);
});
