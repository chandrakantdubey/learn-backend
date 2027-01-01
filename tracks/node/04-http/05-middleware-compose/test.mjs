import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { compose } = await load(import.meta.url);

test('runs in onion order', async () => {
  const log = [];
  const mw = (name) => async (ctx, next) => { log.push(`${name} in`); await next(); log.push(`${name} out`); };
  await compose([mw('a'), mw('b'), mw('c')])({}, async () => { log.push('handler'); });
  assert.deepEqual(log, ['a in', 'b in', 'c in', 'handler', 'c out', 'b out', 'a out']);
});

test('middleware share ctx', async () => {
  const ctx = {};
  await compose([
    async (c, next) => { c.user = 'ann'; await next(); },
    async (c, next) => { c.greeting = `hi ${c.user}`; await next(); },
  ])(ctx);
  assert.equal(ctx.greeting, 'hi ann');
});

test('not calling next stops the chain', async () => {
  const log = [];
  await compose([
    async () => { log.push('gate'); },
    async () => { log.push('never'); },
  ])({}, async () => log.push('handler'));
  assert.deepEqual(log, ['gate']);
});

test('works with no middleware and with no terminal handler', async () => {
  await compose([])({});
  const log = [];
  await compose([])({}, async () => log.push('last'));
  assert.deepEqual(log, ['last']);
});

test('async errors propagate and can be handled by an outer middleware', async () => {
  const ctx = {};
  await compose([
    async (c, next) => { try { await next(); } catch (e) { c.error = e.message; } },
    async () => { throw new Error('inner failure'); },
  ])(ctx);
  assert.equal(ctx.error, 'inner failure');
});

test('synchronous throws become rejections', async () => {
  const run = compose([() => { throw new Error('sync'); }]);
  const p = run({});
  assert.ok(p instanceof Promise);
  await assert.rejects(p, /sync/);
});

test('errors in the terminal handler propagate too', async () => {
  await assert.rejects(compose([async (c, next) => next()])({}, async () => { throw new Error('handler'); }), /handler/);
});

test('calling next twice rejects', async () => {
  const run = compose([async (c, next) => { await next(); await next(); }, async () => {}]);
  await assert.rejects(run({}), /next\(\) called multiple times/);
});

test('return value of the terminal handler flows back through next()', async () => {
  let seen;
  await compose([async (c, next) => { seen = await next(); }])({}, async () => 42);
  assert.equal(seen, 42);
});

test('compose validates its input eagerly', () => {
  assert.throws(() => compose('nope'), TypeError);
  assert.throws(() => compose([() => {}, 5]), TypeError);
});

test('a composed chain can be reused concurrently with independent state', async () => {
  const run = compose([async (c, next) => { await new Promise((r) => setTimeout(r, c.ms)); await next(); }]);
  const order = [];
  await Promise.all([
    run({ ms: 20 }, async () => order.push('slow')),
    run({ ms: 1 }, async () => order.push('fast')),
  ]);
  assert.deepEqual(order, ['fast', 'slow']);
});
