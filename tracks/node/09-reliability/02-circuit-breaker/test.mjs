import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { CircuitOpenError, createBreaker } = await load(import.meta.url);

const fail = async () => { throw new Error('down'); };
const ok = async () => 'ok';

function setup(options = {}) {
  let t = 0;
  const breaker = createBreaker({ failureThreshold: 3, resetMs: 1000, now: () => t, ...options });
  return { breaker, advance: (ms) => { t += ms; } };
}

async function trip(breaker, n = 3) {
  for (let i = 0; i < n; i++) await assert.rejects(breaker.call(fail), /down/);
}

test('closed: passes results and errors through', async () => {
  const { breaker } = setup();
  assert.equal(await breaker.call(ok), 'ok');
  assert.equal(await breaker.call(() => 'sync'), 'sync');
  await assert.rejects(breaker.call(fail), /down/);
  assert.equal(breaker.state, 'closed');
});

test('opens after the threshold of consecutive failures and fails fast', async () => {
  const { breaker } = setup();
  await trip(breaker);
  assert.equal(breaker.state, 'open');
  let called = false;
  await assert.rejects(breaker.call(async () => { called = true; }), (e) => e instanceof CircuitOpenError && e.code === 'CIRCUIT_OPEN');
  assert.equal(called, false);
});

test('a success resets the consecutive failure count', async () => {
  const { breaker } = setup();
  await trip(breaker, 2);
  await breaker.call(ok);
  await trip(breaker, 2);
  assert.equal(breaker.state, 'closed');
});

test('half-open after resetMs; a successful trial closes the circuit', async () => {
  const { breaker, advance } = setup();
  await trip(breaker);
  advance(999);
  assert.equal(breaker.state, 'open');
  advance(1);
  assert.equal(breaker.state, 'half_open');
  assert.equal(await breaker.call(ok), 'ok');
  assert.equal(breaker.state, 'closed');
  await trip(breaker, 2);
  assert.equal(breaker.state, 'closed', 'failure count must have been reset');
});

test('a failed trial re-opens and restarts the timer', async () => {
  const { breaker, advance } = setup();
  await trip(breaker);
  advance(1000);
  await assert.rejects(breaker.call(fail), /down/);
  assert.equal(breaker.state, 'open');
  advance(999);
  assert.equal(breaker.state, 'open');
  advance(1);
  assert.equal(breaker.state, 'half_open');
});

test('half-open lets only halfOpenMax trials through at once', async () => {
  const { breaker, advance } = setup({ halfOpenMax: 1 });
  await trip(breaker);
  advance(1000);
  let release;
  const slow = breaker.call(() => new Promise((r) => { release = r; }));
  await assert.rejects(breaker.call(ok), CircuitOpenError);
  release('done');
  assert.equal(await slow, 'done');
  assert.equal(breaker.state, 'closed');
});

test('isFailure filters errors that should not trip the breaker', async () => {
  const { breaker } = setup({ isFailure: (e) => e.status >= 500 });
  const notFound = async () => { throw Object.assign(new Error('404'), { status: 404 }); };
  for (let i = 0; i < 10; i++) await assert.rejects(breaker.call(notFound), /404/);
  assert.equal(breaker.state, 'closed');
  const boom = async () => { throw Object.assign(new Error('500'), { status: 500 }); };
  for (let i = 0; i < 3; i++) await assert.rejects(breaker.call(boom), /500/);
  assert.equal(breaker.state, 'open');
});

test('synchronous throws count as failures', async () => {
  const { breaker } = setup({ failureThreshold: 1 });
  await assert.rejects(breaker.call(() => { throw new Error('sync'); }), /sync/);
  assert.equal(breaker.state, 'open');
});
