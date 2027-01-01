import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { createCache } = await load(import.meta.url);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function clocked(options) {
  let t = 0;
  const cache = createCache({ now: () => t, ...options });
  return { cache, advance: (ms) => { t += ms; } };
}

test('set/get/has/delete/clear', () => {
  const { cache } = clocked({ max: 10, ttlMs: 1000 });
  cache.set('a', 1);
  assert.equal(cache.get('a'), 1);
  assert.equal(cache.has('a'), true);
  assert.equal(cache.get('missing'), undefined);
  assert.equal(cache.delete('a'), true);
  assert.equal(cache.delete('a'), false);
  cache.set('b', 2);
  cache.clear();
  assert.equal(cache.size, 0);
});

test('entries expire after ttl and a hit does not extend it', () => {
  const { cache, advance } = clocked({ max: 10, ttlMs: 1000 });
  cache.set('a', 1);
  advance(999);
  assert.equal(cache.get('a'), 1);
  advance(1);
  assert.equal(cache.get('a'), undefined);
  assert.equal(cache.has('a'), false);
  assert.equal(cache.size, 0);
});

test('per-entry ttl override', () => {
  const { cache, advance } = clocked({ max: 10, ttlMs: 1000 });
  cache.set('short', 1, 10);
  cache.set('long', 2, 5000);
  advance(11);
  assert.equal(cache.get('short'), undefined);
  assert.equal(cache.get('long'), 2);
});

test('evicts the least recently used entry', () => {
  const { cache } = clocked({ max: 3, ttlMs: 1000 });
  cache.set('a', 1); cache.set('b', 2); cache.set('c', 3);
  cache.get('a'); // a is now the most recent; b is the oldest
  cache.set('d', 4);
  assert.equal(cache.has('b'), false);
  assert.deepEqual(['a', 'c', 'd'].map((k) => cache.get(k)), [1, 3, 4]);
  assert.equal(cache.size, 3);
});

test('has() does not change recency; overwriting does not evict others', () => {
  const { cache } = clocked({ max: 2, ttlMs: 1000 });
  cache.set('a', 1); cache.set('b', 2);
  cache.has('a');
  cache.set('c', 3);
  assert.equal(cache.has('a'), false, 'a was least recently used (has() must not refresh it)');
  const second = clocked({ max: 2, ttlMs: 1000 }).cache;
  second.set('a', 1); second.set('b', 2); second.set('a', 10);
  assert.equal(second.size, 2);
  assert.equal(second.get('b'), 2);
});

test('expired entries are purged before evicting live ones', () => {
  const { cache, advance } = clocked({ max: 2, ttlMs: 1000 });
  cache.set('old', 1, 10);
  cache.set('live', 2);
  advance(11);
  cache.set('new', 3);
  assert.equal(cache.get('live'), 2);
  assert.equal(cache.get('new'), 3);
});

test('getOrLoad loads once, then serves from cache (including null)', async () => {
  const { cache } = clocked({ max: 10, ttlMs: 1000 });
  let loads = 0;
  const loader = async () => { loads++; return null; };
  assert.equal(await cache.getOrLoad('k', loader), null);
  assert.equal(await cache.getOrLoad('k', loader), null);
  assert.equal(loads, 1);
});

test('single-flight: concurrent misses share one load', async () => {
  const cache = createCache({ max: 10, ttlMs: 1000 });
  let loads = 0;
  const loader = async () => { loads++; await sleep(20); return 'v'; };
  const results = await Promise.all(Array.from({ length: 50 }, () => cache.getOrLoad('hot', loader)));
  assert.equal(loads, 1);
  assert.ok(results.every((r) => r === 'v'));
});

test('failed loads are not cached and all waiters see the error', async () => {
  const cache = createCache({ max: 10, ttlMs: 1000 });
  let loads = 0;
  const flaky = async () => { loads++; await sleep(5); if (loads === 1) throw new Error('db down'); return 'ok'; };
  const settled = await Promise.allSettled([cache.getOrLoad('k', flaky), cache.getOrLoad('k', flaky)]);
  assert.deepEqual(settled.map((s) => s.status), ['rejected', 'rejected']);
  assert.equal(loads, 1);
  assert.equal(await cache.getOrLoad('k', flaky), 'ok');
  assert.equal(loads, 2);
});

test('a load that was invalidated while running does not store stale data', async () => {
  const cache = createCache({ max: 10, ttlMs: 1000 });
  const p = cache.getOrLoad('k', async () => { await sleep(20); return 'stale'; });
  cache.delete('k');
  assert.equal(await p, 'stale');
  assert.equal(cache.has('k'), false);
  assert.equal(await cache.getOrLoad('k', async () => 'fresh'), 'fresh');
});

test('expired entries reload', async () => {
  const { cache, advance } = clocked({ max: 10, ttlMs: 100 });
  let n = 0;
  await cache.getOrLoad('k', async () => ++n);
  advance(101);
  assert.equal(await cache.getOrLoad('k', async () => ++n), 2);
});
