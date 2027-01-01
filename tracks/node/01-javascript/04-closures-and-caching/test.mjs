import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { once, memoize, memoizeAsync, createIdGenerator } = await load(import.meta.url);

test('once runs fn a single time and returns the first result', () => {
  let calls = 0;
  const f = once((x) => { calls++; return x * 2; });
  assert.equal(f(2), 4);
  assert.equal(f(100), 4);
  assert.equal(calls, 1);
});

test('once rethrows the first error without retrying', () => {
  let calls = 0;
  const f = once(() => { calls++; throw new Error('boom'); });
  assert.throws(f, /boom/);
  assert.throws(f, /boom/);
  assert.equal(calls, 1);
});

test('memoize caches by arguments, including falsy results', () => {
  let calls = 0;
  const f = memoize((a, b) => { calls++; return a + b === 0 ? 0 : a + b; });
  assert.equal(f(1, 2), 3);
  assert.equal(f(1, 2), 3);
  assert.equal(f(0, 0), 0);
  assert.equal(f(0, 0), 0);
  assert.equal(calls, 2);
});

test('memoize accepts a custom key function', () => {
  let calls = 0;
  const f = memoize((u) => { calls++; return u.id; }, (u) => u.id);
  f({ id: 1, extra: 'a' });
  f({ id: 1, extra: 'b' });
  assert.equal(calls, 1);
});

test('memoizeAsync dedupes concurrent calls', async () => {
  let calls = 0;
  const f = memoizeAsync(async (x) => { calls++; await new Promise((r) => setTimeout(r, 10)); return x; });
  const [a, b, c] = await Promise.all([f(1), f(1), f(2)]);
  assert.deepEqual([a, b, c], [1, 1, 2]);
  assert.equal(calls, 2);
});

test('memoizeAsync evicts rejected promises so the next call retries', async () => {
  let calls = 0;
  const f = memoizeAsync(async () => { calls++; if (calls === 1) throw new Error('flaky'); return 'ok'; });
  await assert.rejects(f(), /flaky/);
  assert.equal(await f(), 'ok');
  assert.equal(await f(), 'ok');
  assert.equal(calls, 2);
});

test('id generators are independent', () => {
  const a = createIdGenerator('a');
  const b = createIdGenerator('b');
  assert.equal(a(), 'a-1');
  assert.equal(a(), 'a-2');
  assert.equal(b(), 'b-1');
});
