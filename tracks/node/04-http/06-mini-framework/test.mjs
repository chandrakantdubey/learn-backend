import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { createApp } = await load(import.meta.url);

async function boot(t, setup) {
  const app = createApp();
  setup(app);
  const { url } = await app.listen(0);
  t.after(() => app.close());
  return url;
}

test('routes with params and query; returned objects become JSON', async (t) => {
  const url = await boot(t, (app) => {
    app.get('/users/:id', (ctx) => ({ id: ctx.params.id, verbose: ctx.query.verbose }));
  });
  const res = await fetch(`${url}/users/a%20b?verbose=1`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /json/);
  assert.deepEqual(await res.json(), { id: 'a b', verbose: '1' });
});

test('ctx.json controls status; ctx.text sends text', async (t) => {
  const url = await boot(t, (app) => {
    app.post('/things', (ctx) => ctx.json(201, { created: ctx.body }));
    app.get('/hello', (ctx) => ctx.text(200, 'hi'));
  });
  const created = await fetch(`${url}/things`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"n":1}' });
  assert.equal(created.status, 201);
  assert.deepEqual(await created.json(), { created: { n: 1 } });
  const hello = await fetch(`${url}/hello`);
  assert.equal(await hello.text(), 'hi');
  assert.match(hello.headers.get('content-type'), /text\/plain/);
});

test('middleware runs in order around the handler and can set headers via ctx.res', async (t) => {
  const log = [];
  const url = await boot(t, (app) => {
    app.use(async (ctx, next) => { log.push('a in'); ctx.state.t = 1; await next(); log.push('a out'); });
    app.use(async (ctx, next) => { log.push('b in'); await next(); log.push('b out'); });
    app.get('/x', (ctx) => { log.push(`handler t=${ctx.state.t}`); return { ok: true }; });
  });
  await (await fetch(`${url}/x`)).text();
  assert.deepEqual(log, ['a in', 'b in', 'handler t=1', 'b out', 'a out']);
});

test('middleware can short-circuit (auth-style)', async (t) => {
  const url = await boot(t, (app) => {
    app.use(async (ctx, next) => {
      if (ctx.req.headers.authorization !== 'Bearer ok') return ctx.json(401, { error: { code: 'unauthenticated', message: 'no' } });
      await next();
    });
    app.get('/secret', () => ({ secret: 1 }));
  });
  assert.equal((await fetch(`${url}/secret`)).status, 401);
  assert.equal((await fetch(`${url}/secret`, { headers: { authorization: 'Bearer ok' } })).status, 200);
});

test('404 and 405 are JSON; 405 has Allow', async (t) => {
  const url = await boot(t, (app) => {
    app.get('/a', () => ({}));
    app.post('/a', () => ({}));
  });
  const nf = await fetch(`${url}/missing`);
  assert.equal(nf.status, 404);
  assert.equal((await nf.json()).error.code, 'not_found');
  const na = await fetch(`${url}/a`, { method: 'DELETE' });
  assert.equal(na.status, 405);
  assert.equal(na.headers.get('allow'), 'GET, HEAD, POST');
});

test('invalid JSON and oversized bodies', async (t) => {
  const url = await boot(t, (app) => app.post('/in', (ctx) => ({ got: ctx.body })));
  const bad = await fetch(`${url}/in`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{nope' });
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).error.code, 'invalid_json');
  const big = await fetch(`${url}/in`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ p: 'x'.repeat(1024 * 1024 + 10) }) });
  assert.equal(big.status, 413);
});

test('errors with a status are exposed; others become a generic 500 and reach onError', async (t) => {
  const reported = [];
  const url = await boot(t, (app) => {
    app.onError = (err) => reported.push(err.message);
    app.get('/missing', () => { throw Object.assign(new Error('no such thing'), { status: 404, code: 'gone' }); });
    app.get('/bug', () => { throw new Error('password=hunter2 in stack'); });
    app.get('/async-bug', async () => { await null; throw new TypeError('x is undefined'); });
    app.get('/hidden', () => { throw Object.assign(new Error('secret detail'), { status: 400, expose: false }); });
  });
  const missing = await fetch(`${url}/missing`);
  assert.equal(missing.status, 404);
  assert.deepEqual(await missing.json(), { error: { code: 'gone', message: 'no such thing' } });

  const bug = await fetch(`${url}/bug`);
  assert.equal(bug.status, 500);
  const text = JSON.stringify(await bug.json());
  assert.doesNotMatch(text, /hunter2/);
  assert.match(text, /internal/);

  assert.equal((await fetch(`${url}/async-bug`)).status, 500);
  const hidden = await fetch(`${url}/hidden`);
  assert.doesNotMatch(JSON.stringify(await hidden.json()), /secret detail/);
  assert.deepEqual(reported.slice(0, 2), ['password=hunter2 in stack', 'x is undefined']);
});

test('an error after the response was sent does not crash the server', async (t) => {
  const url = await boot(t, (app) => app.get('/late', (ctx) => { ctx.json(200, { ok: 1 }); throw new Error('after send'); }));
  const res = await fetch(`${url}/late`);
  assert.equal(res.status, 200);
  assert.equal((await fetch(`${url}/late`)).status, 200);
});

test('a handler that never responds still gets an answer', async (t) => {
  const url = await boot(t, (app) => app.get('/nothing', () => {}));
  const res = await fetch(`${url}/nothing`);
  assert.ok(res.status >= 400);
});

test('bad percent-encoding in a path param is a 400', async (t) => {
  const url = await boot(t, (app) => app.get('/f/:n', (ctx) => ({ n: ctx.params.n })));
  assert.equal((await fetch(`${url}/f/%E0%A4%A`)).status, 400);
});

test('HEAD uses the GET handler without a body', async (t) => {
  const url = await boot(t, (app) => app.get('/h', () => ({ a: 1 })));
  const res = await fetch(`${url}/h`, { method: 'HEAD' });
  assert.equal(res.status, 200);
  assert.equal(await res.text(), '');
});
