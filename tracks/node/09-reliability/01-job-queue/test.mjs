import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { createQueue } = await load(import.meta.url);

const tick = (ms = 1) => new Promise((r) => setTimeout(r, ms));
const instant = async () => {};

test('processes jobs in FIFO order and returns ids', async () => {
  const seen = [];
  const q = createQueue({ handler: async (p) => { seen.push(p); }, sleep: instant });
  assert.deepEqual([q.add('a'), q.add('b'), q.add('c')], [1, 2, 3]);
  await q.drain();
  assert.deepEqual(seen, ['a', 'b', 'c']);
  assert.deepEqual(q.stats(), { pending: 0, running: 0, waiting: 0, completed: 3, dead: 0 });
});

test('never exceeds the concurrency limit but uses it', async () => {
  let active = 0;
  let peak = 0;
  const q = createQueue({
    concurrency: 3,
    sleep: instant,
    handler: async () => { active++; peak = Math.max(peak, active); await tick(5); active--; },
  });
  for (let i = 0; i < 10; i++) q.add(i);
  await q.drain();
  assert.equal(peak, 3);
});

test('retries with the attempt number and succeeds', async () => {
  const attempts = [];
  const q = createQueue({ sleep: instant, handler: async (p, { attempt }) => { attempts.push(attempt); if (attempt < 3) throw new Error('flaky'); } });
  q.add('x');
  await q.drain();
  assert.deepEqual(attempts, [1, 2, 3]);
  assert.equal(q.stats().completed, 1);
  assert.deepEqual(q.deadLetters, []);
});

test('exhausted jobs land in deadLetters with their error', async () => {
  const q = createQueue({ maxAttempts: 2, sleep: instant, handler: async () => { throw new Error('always'); } });
  const id = q.add({ n: 1 });
  await q.drain();
  assert.equal(q.deadLetters.length, 1);
  assert.equal(q.deadLetters[0].id, id);
  assert.deepEqual(q.deadLetters[0].payload, { n: 1 });
  assert.equal(q.deadLetters[0].attempts, 2);
  assert.match(q.deadLetters[0].error.message, /always/);
  assert.deepEqual(q.stats(), { pending: 0, running: 0, waiting: 0, completed: 0, dead: 1 });
});

test('backoff delays are requested from sleep for each retry', async () => {
  const waits = [];
  const q = createQueue({ maxAttempts: 4, backoffMs: (a) => a * 10, sleep: async (ms) => { waits.push(ms); }, handler: async () => { throw new Error('x'); } });
  q.add(1);
  await q.drain();
  assert.deepEqual(waits, [10, 20, 30]);
});

test('a job waiting for its retry does not block other jobs', async () => {
  let release;
  const gate = new Promise((r) => { release = r; });
  const done = [];
  const q = createQueue({
    concurrency: 1,
    sleep: () => gate,
    handler: async (p, { attempt }) => {
      if (p === 'flaky' && attempt === 1) throw new Error('once');
      done.push(`${p}#${attempt}`);
    },
  });
  q.add('flaky');
  q.add('other');
  await tick(20);
  assert.deepEqual(done, ['other#1'], 'the second job must run while the first waits for backoff');
  assert.equal(q.stats().waiting, 1);
  release();
  await q.drain();
  assert.deepEqual(done, ['other#1', 'flaky#2']);
});

test('drain waits for retries and resolves immediately when idle', async () => {
  const q = createQueue({ sleep: () => tick(10), handler: async (p, { attempt }) => { if (attempt === 1) throw new Error('x'); } });
  await q.drain();
  q.add(1);
  await q.drain();
  assert.equal(q.stats().completed, 1);
});

test('maxPending rejects with QUEUE_FULL', async () => {
  const q = createQueue({ maxPending: 2, sleep: instant, handler: async () => { await tick(20); } });
  q.add(1);
  await tick(1); // job 1 starts running, leaving the pending list empty
  q.add(2);
  q.add(3);
  assert.throws(() => q.add(4), (e) => e.code === 'QUEUE_FULL');
  await q.drain();
  assert.equal(q.stats().completed, 3);
});

test('a synchronous throw in the handler is treated as a failure', async () => {
  const q = createQueue({ maxAttempts: 1, sleep: instant, handler: () => { throw new Error('sync'); } });
  q.add(1);
  await q.drain();
  assert.equal(q.deadLetters.length, 1);
});
