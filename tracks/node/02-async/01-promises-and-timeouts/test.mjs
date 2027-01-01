import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { TimeoutError, delay, timeout, promisify } = await load(import.meta.url);

test('delay resolves with the value after roughly ms', async () => {
  const start = performance.now();
  assert.equal(await delay(30, 'v'), 'v');
  assert.ok(performance.now() - start >= 25);
});

test('timeout passes through a fast result', async () => {
  assert.equal(await timeout(delay(5, 'fast'), 200), 'fast');
});

test('timeout passes through a fast rejection', async () => {
  await assert.rejects(timeout(Promise.reject(new Error('inner')), 200), /inner/);
});

test('timeout rejects with TimeoutError when too slow', async () => {
  await assert.rejects(timeout(delay(200), 20), (err) => {
    assert.ok(err instanceof TimeoutError && err instanceof Error);
    assert.equal(err.name, 'TimeoutError');
    return true;
  });
});

test('timeout clears its timer when the work wins', async () => {
  const realSet = globalThis.setTimeout;
  const realClear = globalThis.clearTimeout;
  const live = new Set();
  globalThis.setTimeout = (fn, ms, ...a) => { const t = realSet(fn, ms, ...a); live.add(t); return t; };
  globalThis.clearTimeout = (t) => { live.delete(t); realClear(t); };
  try {
    await timeout(Promise.resolve(1), 10_000);
    assert.equal(live.size, 0, 'a pending timer was left behind');
  } finally {
    globalThis.setTimeout = realSet;
    globalThis.clearTimeout = realClear;
    for (const t of live) realClear(t);
  }
});

test('promisify resolves, rejects and keeps this', async () => {
  const obj = {
    k: 10,
    add(a, b, cb) { setImmediate(() => cb(null, a + b + this.k)); },
    fail(cb) { setImmediate(() => cb(new Error('nope'))); },
  };
  obj.addP = promisify(obj.add);
  obj.failP = promisify(obj.fail);
  assert.equal(await obj.addP(1, 2), 13);
  await assert.rejects(obj.failP(), /nope/);
});
