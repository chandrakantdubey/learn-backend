import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { sleep, withDeadline, firstSuccess } = await load(import.meta.url);

test('sleep resolves after the delay', async () => {
  const t = performance.now();
  await sleep(30);
  assert.ok(performance.now() - t >= 25);
});

test('sleep rejects with the signal reason when aborted mid-wait', async () => {
  const c = new AbortController();
  const reason = new Error('stop');
  const p = sleep(5_000, c.signal);
  setTimeout(() => c.abort(reason), 10);
  const t = performance.now();
  await assert.rejects(p, (e) => e === reason);
  assert.ok(performance.now() - t < 1_000);
});

test('sleep rejects at once for an already-aborted signal', async () => {
  const reason = new Error('pre');
  await assert.rejects(sleep(5_000, AbortSignal.abort(reason)), (e) => e === reason);
});

test('sleep removes its abort listener after finishing', async () => {
  const c = new AbortController();
  const added = [];
  const origAdd = c.signal.addEventListener.bind(c.signal);
  const origRemove = c.signal.removeEventListener.bind(c.signal);
  const removed = [];
  c.signal.addEventListener = (type, fn, o) => { added.push(fn); return origAdd(type, fn, o); };
  c.signal.removeEventListener = (type, fn, o) => { removed.push(fn); return origRemove(type, fn, o); };
  await sleep(5, c.signal);
  assert.ok(added.length >= 1);
  assert.ok(removed.includes(added[0]), 'listener was not removed');
});

test('withDeadline returns the result when fast enough', async () => {
  assert.equal(await withDeadline(async () => 'fine', 200), 'fine');
});

test('withDeadline aborts the signal and rejects with TimeoutError', async () => {
  let seen;
  await assert.rejects(
    withDeadline(async (signal) => { seen = signal; await sleep(500, signal).catch(() => {}); return 'late'; }, 20),
    (e) => e.name === 'TimeoutError',
  );
  assert.equal(seen.aborted, true);
});

test('withDeadline propagates run errors', async () => {
  await assert.rejects(withDeadline(async () => { throw new Error('inner'); }, 200), /inner/);
});

test('firstSuccess resolves with the fastest success and aborts the rest', async () => {
  const signals = [];
  const mk = (ms, value, fail) => async (signal) => {
    signals.push(signal);
    await sleep(ms, signal);
    if (fail) throw new Error('fail');
    return value;
  };
  const out = await firstSuccess([mk(5, 'fast-fail', true), mk(40, 'winner'), mk(400, 'slow')]);
  assert.equal(out, 'winner');
  assert.ok(signals.every((s) => s === signals[0]));
  assert.equal(signals[0].aborted, true);
});

test('firstSuccess rejects with AggregateError when all fail', async () => {
  await assert.rejects(
    firstSuccess([async () => { throw new Error('a'); }, async () => { throw new Error('b'); }]),
    (e) => e instanceof AggregateError && e.errors.length === 2,
  );
});
