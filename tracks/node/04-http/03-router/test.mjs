import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { createRouter } = await load(import.meta.url);

const h = (name) => Object.assign(() => name, { label: name });

test('matches static paths and returns the handler', () => {
  const r = createRouter();
  const health = h('health');
  r.add('GET', '/health', health);
  const hit = r.match('GET', '/health');
  assert.equal(hit.handler, health);
  assert.deepEqual(hit.params, {});
});

test('extracts and decodes params', () => {
  const r = createRouter();
  r.add('GET', '/users/:id/orders/:orderId', h('x'));
  const hit = r.match('GET', '/users/42/orders/a%2Fb%20c');
  assert.deepEqual(hit.params, { id: '42', orderId: 'a/b c' });
});

test('static segments beat params in either registration order', () => {
  for (const order of [0, 1]) {
    const r = createRouter();
    const me = h('me');
    const byId = h('byId');
    if (order === 0) { r.add('GET', '/users/me', me); r.add('GET', '/users/:id', byId); }
    else { r.add('GET', '/users/:id', byId); r.add('GET', '/users/me', me); }
    assert.equal(r.match('GET', '/users/me').handler, me);
    assert.equal(r.match('GET', '/users/7').handler, byId);
  }
});

test('earlier static segments outrank later ones', () => {
  const r = createRouter();
  const a = h('a');
  const b = h('b');
  r.add('GET', '/:x/settings', b);
  r.add('GET', '/admin/:y', a);
  assert.equal(r.match('GET', '/admin/settings').handler, a);
});

test('404 for unknown path or wrong segment count', () => {
  const r = createRouter();
  r.add('GET', '/users/:id', h('x'));
  assert.deepEqual(r.match('GET', '/nope'), { status: 404 });
  assert.deepEqual(r.match('GET', '/users'), { status: 404 });
  assert.deepEqual(r.match('GET', '/users/1/extra'), { status: 404 });
  assert.deepEqual(r.match('GET', '/users//'), { status: 404 });
});

test('405 lists allowed methods, sorted, with HEAD when GET is allowed', () => {
  const r = createRouter();
  r.add('POST', '/items', h('create'));
  r.add('GET', '/items', h('list'));
  r.add('DELETE', '/items/:id', h('del'));
  assert.deepEqual(r.match('PUT', '/items'), { status: 405, allow: ['GET', 'HEAD', 'POST'] });
  assert.deepEqual(r.match('GET', '/items/1'), { status: 405, allow: ['DELETE'] });
});

test('HEAD falls back to GET; an explicit HEAD handler wins', () => {
  const r = createRouter();
  const get = h('get');
  r.add('GET', '/a', get);
  assert.equal(r.match('HEAD', '/a').handler, get);
  const head = h('head');
  r.add('HEAD', '/a', head);
  assert.equal(r.match('HEAD', '/a').handler, head);
});

test('trailing slash is ignored; methods are case-insensitive', () => {
  const r = createRouter();
  const list = h('list');
  r.add('get', '/items/', list);
  assert.equal(r.match('GET', '/items').handler, list);
  assert.equal(r.match('get', '/items/').handler, list);
});

test('root path works', () => {
  const r = createRouter();
  const root = h('root');
  r.add('GET', '/', root);
  assert.equal(r.match('GET', '/').handler, root);
});

test('bad percent-encoding in a param is a 400', () => {
  const r = createRouter();
  r.add('GET', '/files/:name', h('x'));
  assert.deepEqual(r.match('GET', '/files/%E0%A4%A'), { status: 400 });
});

test('param values like __proto__ are plain data', () => {
  const r = createRouter();
  r.add('GET', '/k/:__proto__', h('x'));
  const hit = r.match('GET', '/k/polluted');
  assert.equal(({}).polluted, undefined);
  assert.ok(hit.handler);
});

test('duplicate registration throws', () => {
  const r = createRouter();
  r.add('GET', '/a/:id', h('x'));
  assert.throws(() => r.add('GET', '/a/:other', h('y')));
  r.add('POST', '/a/:id', h('z'));
});
