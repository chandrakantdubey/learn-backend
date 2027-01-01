import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { createHealth } = await load(import.meta.url);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const up = async () => {};
const boom = async () => { throw new Error('connect ECONNREFUSED 10.0.0.5:5432 password=hunter2'); };

test('liveness never runs checks', () => {
  const h = createHealth({ checks: { db: { check: () => assert.fail('must not run') } } });
  assert.deepEqual(h.liveness(), { status: 200, body: { status: 'ok' } });
});

test('all checks up => 200 ok with per-check status', async () => {
  const h = createHealth({ checks: { db: { check: up }, cache: { check: up } } });
  const { status, body } = await h.readiness();
  assert.equal(status, 200);
  assert.equal(body.status, 'ok');
  assert.deepEqual(Object.keys(body.checks), ['db', 'cache']);
  assert.equal(body.checks.db.status, 'up');
  assert.equal(typeof body.checks.db.ms, 'number');
});

test('a critical failure => 503 unavailable, without leaking the error message', async () => {
  const reported = [];
  const h = createHealth({ checks: { db: { check: boom }, cache: { check: up } }, onError: (n, e) => reported.push([n, e.message]) });
  const { status, body } = await h.readiness();
  assert.equal(status, 503);
  assert.equal(body.status, 'unavailable');
  assert.deepEqual({ status: body.checks.db.status, reason: body.checks.db.reason }, { status: 'down', reason: 'error' });
  assert.equal(JSON.stringify(body).includes('hunter2'), false);
  assert.equal(reported.length, 1);
  assert.equal(reported[0][0], 'db');
  assert.match(reported[0][1], /ECONNREFUSED/);
});

test('a non-critical failure => 200 degraded', async () => {
  const h = createHealth({ checks: { db: { check: up }, recs: { check: boom, critical: false } } });
  const { status, body } = await h.readiness();
  assert.equal(status, 200);
  assert.equal(body.status, 'degraded');
  assert.equal(body.checks.recs.status, 'down');
});

test('critical defaults to true', async () => {
  const h = createHealth({ checks: { db: { check: boom } } });
  assert.equal((await h.readiness()).status, 503);
});

test('a hung check times out and is reported as timeout', async () => {
  const errors = [];
  const h = createHealth({ checks: { db: { check: () => new Promise(() => {}) } }, timeoutMs: 30, onError: (n, e) => errors.push(e.name) });
  const started = performance.now();
  const { status, body } = await h.readiness();
  assert.equal(status, 503);
  assert.equal(body.checks.db.reason, 'timeout');
  assert.ok(performance.now() - started < 1000);
  assert.deepEqual(errors, ['TimeoutError']);
});

test('checks run in parallel and sync throws are failures', async () => {
  const h = createHealth({ checks: { a: { check: () => sleep(60) }, b: { check: () => sleep(60) }, c: { check: () => { throw new Error('sync'); }, critical: false } } });
  const started = performance.now();
  const { body } = await h.readiness();
  assert.ok(performance.now() - started < 110, 'checks must not run sequentially');
  assert.equal(body.checks.c.status, 'down');
});

test('elapsed time uses the injected clock', async () => {
  let t = 1000;
  const h = createHealth({ now: () => t, checks: { db: { check: async () => { t += 42; } } } });
  assert.equal((await h.readiness()).body.checks.db.ms, 42);
});

test('shutting down => 503 shutting_down without running checks', async () => {
  const h = createHealth({ checks: { db: { check: () => assert.fail('must not run') } } });
  h.setShuttingDown();
  assert.deepEqual(await h.readiness(), { status: 503, body: { status: 'shutting_down' } });
  assert.equal(h.liveness().status, 200, 'liveness stays green while draining');
});

test('results are cached for cacheMs and concurrent calls share one run', async () => {
  let t = 0;
  let runs = 0;
  const h = createHealth({ cacheMs: 1000, now: () => t, checks: { db: { check: async () => { runs++; await sleep(10); } } } });
  await Promise.all([h.readiness(), h.readiness(), h.readiness()]);
  assert.equal(runs, 1);
  t = 999;
  await h.readiness();
  assert.equal(runs, 1);
  t = 1000;
  await h.readiness();
  assert.equal(runs, 2);
});

test('without cacheMs every call runs the checks', async () => {
  let runs = 0;
  const h = createHealth({ checks: { db: { check: async () => { runs++; } } } });
  await h.readiness();
  await h.readiness();
  assert.equal(runs, 2);
});
