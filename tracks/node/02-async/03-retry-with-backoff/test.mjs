import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { retry } = await load(import.meta.url);

function recorder() {
  const waits = [];
  return { waits, sleep: async (ms) => { waits.push(ms); } };
}

test('returns immediately on success without sleeping', async () => {
  const r = recorder();
  assert.equal(await retry(async () => 'ok', { sleep: r.sleep }), 'ok');
  assert.deepEqual(r.waits, []);
});

test('retries until success and passes the attempt number', async () => {
  const r = recorder();
  const seen = [];
  const out = await retry(async (n) => { seen.push(n); if (n < 2) throw new Error('x'); return 'done'; }, { sleep: r.sleep });
  assert.equal(out, 'done');
  assert.deepEqual(seen, [0, 1, 2]);
  assert.deepEqual(r.waits, [100, 200]);
});

test('rethrows the last error after retries are exhausted', async () => {
  const r = recorder();
  let calls = 0;
  await assert.rejects(retry(async () => { throw new Error(`fail ${++calls}`); }, { retries: 2, sleep: r.sleep }), /fail 3/);
  assert.equal(calls, 3);
  assert.equal(r.waits.length, 2);
});

test('retries: 0 means a single attempt', async () => {
  let calls = 0;
  await assert.rejects(retry(async () => { calls++; throw new Error('x'); }, { retries: 0, sleep: async () => {} }));
  assert.equal(calls, 1);
});

test('delays are capped by maxMs and use factor/baseMs', async () => {
  const r = recorder();
  await assert.rejects(retry(async () => { throw new Error('x'); }, { retries: 4, baseMs: 50, factor: 3, maxMs: 200, sleep: r.sleep }));
  assert.deepEqual(r.waits, [50, 150, 200, 200]);
});

test('shouldRetry false rethrows at once', async () => {
  const r = recorder();
  let calls = 0;
  const err = Object.assign(new Error('bad request'), { status: 400 });
  await assert.rejects(
    retry(async () => { calls++; throw err; }, { shouldRetry: (e) => e.status >= 500, sleep: r.sleep }),
    (e) => e === err,
  );
  assert.equal(calls, 1);
  assert.deepEqual(r.waits, []);
});

test('jitter scales the delay by random()', async () => {
  const r = recorder();
  await assert.rejects(retry(async () => { throw new Error('x'); }, { retries: 2, jitter: true, random: () => 0.5, sleep: r.sleep }));
  assert.deepEqual(r.waits, [50, 100]);
});
