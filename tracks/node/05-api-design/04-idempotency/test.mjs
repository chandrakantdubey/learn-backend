import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { requestFingerprint, IdempotencyConflictError, createIdempotencyStore } = await load(import.meta.url);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('fingerprint ignores key order and method case, but not content', () => {
  const a = requestFingerprint({ method: 'post', path: '/pay', body: { amount: 5, to: 'x' } });
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.equal(a, requestFingerprint({ method: 'POST', path: '/pay', body: { to: 'x', amount: 5 } }));
  assert.notEqual(a, requestFingerprint({ method: 'POST', path: '/pay', body: { to: 'x', amount: 6 } }));
  assert.notEqual(a, requestFingerprint({ method: 'POST', path: '/other', body: { to: 'x', amount: 5 } }));
  assert.equal(requestFingerprint({ method: 'DELETE', path: '/a' }), requestFingerprint({ method: 'DELETE', path: '/a', body: null }));
});

test('first call executes, repeat replays without executing', async () => {
  const store = createIdempotencyStore();
  let calls = 0;
  const fn = async () => ({ charge: ++calls });
  const first = await store.run('k1', 'fp', fn);
  const second = await store.run('k1', 'fp', fn);
  assert.deepEqual(first, { replayed: false, value: { charge: 1 } });
  assert.deepEqual(second, { replayed: true, value: { charge: 1 } });
  assert.equal(calls, 1);
});

test('different keys execute independently', async () => {
  const store = createIdempotencyStore();
  let calls = 0;
  await store.run('a', 'fp', async () => ++calls);
  await store.run('b', 'fp', async () => ++calls);
  assert.equal(calls, 2);
});

test('concurrent duplicates share one execution', async () => {
  const store = createIdempotencyStore();
  let calls = 0;
  const fn = async () => { calls++; await sleep(20); return 'result'; };
  const results = await Promise.all([store.run('k', 'fp', fn), store.run('k', 'fp', fn), store.run('k', 'fp', fn)]);
  assert.equal(calls, 1);
  assert.deepEqual(results.map((r) => r.replayed), [false, true, true]);
  assert.ok(results.every((r) => r.value === 'result'));
});

test('same key with a different fingerprint is rejected, even while in flight', async () => {
  const store = createIdempotencyStore();
  const slow = store.run('k', 'fp1', async () => { await sleep(20); return 1; });
  await assert.rejects(store.run('k', 'fp2', async () => 2), (e) => e instanceof IdempotencyConflictError && e.status === 422 && e.code === 'idempotency_key_reuse');
  await slow;
  await assert.rejects(store.run('k', 'fp2', async () => 2), IdempotencyConflictError);
});

test('failure releases the key; waiting duplicates see the same error', async () => {
  const store = createIdempotencyStore();
  let calls = 0;
  const failing = async () => { calls++; await sleep(10); throw new Error('card declined'); };
  const results = await Promise.allSettled([store.run('k', 'fp', failing), store.run('k', 'fp', failing)]);
  assert.deepEqual(results.map((r) => r.status), ['rejected', 'rejected']);
  assert.equal(calls, 1);
  assert.equal(store.size, 0);
  const retry = await store.run('k', 'fp', async () => 'ok');
  assert.deepEqual(retry, { replayed: false, value: 'ok' });
});

test('a synchronous throw in fn is also a rejection and releases the key', async () => {
  const store = createIdempotencyStore();
  await assert.rejects(store.run('k', 'fp', () => { throw new Error('sync'); }), /sync/);
  assert.equal(store.size, 0);
});

test('entries expire ttlMs after completion', async () => {
  let t = 1000;
  const store = createIdempotencyStore({ ttlMs: 500, now: () => t });
  let calls = 0;
  await store.run('k', 'fp', async () => ++calls);
  t += 499;
  assert.equal((await store.run('k', 'fp', async () => ++calls)).replayed, true);
  t += 2;
  const again = await store.run('k', 'fp', async () => ++calls);
  assert.deepEqual(again, { replayed: false, value: 2 });
});

test('size reflects live entries and drops expired ones', async () => {
  let t = 0;
  const store = createIdempotencyStore({ ttlMs: 100, now: () => t });
  await store.run('a', 'fp', async () => 1);
  await store.run('b', 'fp', async () => 1);
  assert.equal(store.size, 2);
  t = 200;
  assert.equal(store.size, 0);
});
