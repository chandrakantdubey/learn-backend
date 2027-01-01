import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';

const target = process.env.PROJECT_TARGET === 'reference' ? 'reference' : 'starter';
const { createApp } = await import(`../${target}/app.mjs`);

const TOKENS = { tok_ann: 'ann', tok_bo: 'bo' };
let keyCounter = 0;

async function boot(t, items = [{ sku: 'lamp', name: 'Desk lamp', quantity: 8 }]) {
  const db = new DatabaseSync(':memory:');
  const app = createApp({ db, tokens: TOKENS });
  for (const item of items) app.addItem(item);
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  t.after(() => { app.server.closeAllConnections(); app.server.close(); });
  const base = `http://127.0.0.1:${app.server.address().port}`;

  async function call(method, path, { token = 'tok_ann', body, key, headers = {} } = {}) {
    const h = { ...headers };
    if (token) h.authorization = `Bearer ${token}`;
    if (body !== undefined) h['content-type'] = 'application/json';
    if (key) h['idempotency-key'] = key;
    const res = await fetch(base + path, { method, headers: h, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); } catch { json = undefined; }
    return { status: res.status, headers: res.headers, json };
  }
  const reserve = (body, opts = {}) => call('POST', '/v1/reservations', { body, key: `k${++keyCounter}`, ...opts });
  const available = async (sku = 'lamp') => (await call('GET', '/v1/items?limit=100')).json.data.find((i) => i.sku === sku).available;
  return { db, call, reserve, available };
}

test('health check needs no authentication', async (t) => {
  const { call } = await boot(t);
  const r = await call('GET', '/healthz', { token: null });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { status: 'ok' });
});

test('authentication: missing, malformed and unknown tokens are 401', async (t) => {
  const { call } = await boot(t);
  assert.equal((await call('GET', '/v1/items', { token: null })).status, 401);
  assert.equal((await call('GET', '/v1/items', { token: 'nope' })).status, 401);
  assert.equal((await call('GET', '/v1/items', { token: null, headers: { authorization: 'Basic abc' } })).status, 401);
  assert.equal((await call('GET', '/v1/items', { token: '__proto__' })).status, 401);
  assert.equal((await call('GET', '/v1/items', { token: null })).json.error.code, 'unauthenticated');
});

test('routing: unknown path is 404, wrong method is 405 with Allow', async (t) => {
  const { call } = await boot(t);
  assert.equal((await call('GET', '/v1/nothing')).status, 404);
  const r = await call('DELETE', '/v1/reservations');
  assert.equal(r.status, 405);
  assert.match(r.headers.get('allow'), /GET/);
  assert.match(r.headers.get('allow'), /POST/);
});

test('reserving reduces availability and returns the reservation', async (t) => {
  const { reserve, available, call } = await boot(t);
  const r = await reserve({ sku: 'lamp', quantity: 3 });
  assert.equal(r.status, 201);
  assert.deepEqual({ ...r.json, id: typeof r.json.id }, { id: 'number', sku: 'lamp', quantity: 3, status: 'active' });
  assert.equal(r.headers.get('location'), `/v1/reservations/${r.json.id}`);
  assert.equal(await available(), 5);
  const got = await call('GET', `/v1/reservations/${r.json.id}`);
  assert.deepEqual(got.json, r.json);
});

test('validation rejects bad input without touching stock', async (t) => {
  const { reserve, available, call } = await boot(t);
  const bad = [{ sku: 'lamp', quantity: 0 }, { sku: 'lamp', quantity: -1 }, { sku: 'lamp', quantity: 1.5 }, { sku: 'lamp', quantity: '2' }, { sku: 'lamp', quantity: 11 }, { sku: 'lamp' }, { sku: '', quantity: 1 }, { sku: 5, quantity: 1 }, { quantity: 1 }, null, [], 'text'];
  for (const body of bad) {
    const r = await reserve(body);
    assert.equal(r.status, 400, JSON.stringify(body));
    assert.equal(r.json.error.code, 'validation_failed');
  }
  assert.equal((await call('POST', '/v1/reservations', { body: '{not json', key: 'x' })).status, 400);
  assert.equal(await available(), 8);
});

test('unknown sku is 404; insufficient stock is 409 and creates nothing', async (t) => {
  const { reserve, available, call } = await boot(t);
  assert.equal((await reserve({ sku: 'ghost', quantity: 1 })).json.error.code, 'item_not_found');
  await reserve({ sku: 'lamp', quantity: 8 - 2 });
  const over = await reserve({ sku: 'lamp', quantity: 3 });
  assert.equal(over.status, 409);
  assert.equal(over.json.error.code, 'insufficient_stock');
  assert.equal(await available(), 2);
  assert.equal((await call('GET', '/v1/reservations')).json.data.length, 1);
});

test('content-type and body size limits', async (t) => {
  const { call } = await boot(t);
  const big = await call('POST', '/v1/reservations', { body: JSON.stringify({ sku: 'lamp', quantity: 1, pad: 'x'.repeat(20_000) }), key: 'big' });
  assert.equal(big.status, 413);
});

test('a non-JSON content type is 415', async (t) => {
  const db = new DatabaseSync(':memory:');
  const app = createApp({ db, tokens: TOKENS });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  t.after(() => { app.server.closeAllConnections(); app.server.close(); });
  const res = await fetch(`http://127.0.0.1:${app.server.address().port}/v1/reservations`, {
    method: 'POST',
    headers: { authorization: 'Bearer tok_ann', 'content-type': 'text/plain', 'idempotency-key': 'k' },
    body: '{"sku":"lamp","quantity":1}',
  });
  assert.equal(res.status, 415);
});

test('an Idempotency-Key is required', async (t) => {
  const { call } = await boot(t);
  const r = await call('POST', '/v1/reservations', { body: { sku: 'lamp', quantity: 1 } });
  assert.equal(r.status, 400);
  assert.equal(r.json.error.code, 'idempotency_key_required');
});

test('idempotency: same key and request replays one reservation', async (t) => {
  const { call, available } = await boot(t);
  const first = await call('POST', '/v1/reservations', { body: { sku: 'lamp', quantity: 2 }, key: 'same' });
  const second = await call('POST', '/v1/reservations', { body: { sku: 'lamp', quantity: 2 }, key: 'same' });
  assert.equal(first.status, 201);
  assert.equal(second.status, 201);
  assert.deepEqual(second.json, first.json);
  assert.equal(second.headers.get('idempotent-replay'), 'true');
  assert.equal(first.headers.get('idempotent-replay'), null);
  assert.equal(await available(), 6);
  assert.equal((await call('GET', '/v1/reservations')).json.data.length, 1);
});

test('idempotency: concurrent duplicates create exactly one reservation', async (t) => {
  const { call, available } = await boot(t);
  const all = await Promise.all(Array.from({ length: 10 }, () => call('POST', '/v1/reservations', { body: { sku: 'lamp', quantity: 1 }, key: 'dup' })));
  assert.ok(all.every((r) => r.status === 201));
  assert.equal(new Set(all.map((r) => r.json.id)).size, 1);
  assert.equal(await available(), 7);
});

test('idempotency: same key with a different request is 422; keys are per user', async (t) => {
  const { call, available } = await boot(t);
  await call('POST', '/v1/reservations', { body: { sku: 'lamp', quantity: 1 }, key: 'k' });
  const diff = await call('POST', '/v1/reservations', { body: { sku: 'lamp', quantity: 2 }, key: 'k' });
  assert.equal(diff.status, 422);
  assert.equal(diff.json.error.code, 'idempotency_key_reuse');
  const other = await call('POST', '/v1/reservations', { body: { sku: 'lamp', quantity: 2 }, key: 'k', token: 'tok_bo' });
  assert.equal(other.status, 201, 'another user may reuse the key string');
  assert.equal(await available(), 5);
});

test('idempotency: a failed attempt is not remembered, so the key can be retried', async (t) => {
  const { call, available } = await boot(t, [{ sku: 'lamp', name: 'Lamp', quantity: 1 }]);
  await call('POST', '/v1/reservations', { body: { sku: 'lamp', quantity: 1 }, key: 'a' });
  const failed = await call('POST', '/v1/reservations', { body: { sku: 'lamp', quantity: 1 }, key: 'retry-me', token: 'tok_bo' });
  assert.equal(failed.status, 409);
  await call('POST', '/v1/reservations/1/cancel');
  const retried = await call('POST', '/v1/reservations', { body: { sku: 'lamp', quantity: 1 }, key: 'retry-me', token: 'tok_bo' });
  assert.equal(retried.status, 201);
  assert.equal(await available(), 0);
});

test('concurrency: 25 racing requests for 5 units sell exactly 5', async (t) => {
  const { reserve, available, call } = await boot(t, [{ sku: 'rare', name: 'Rare', quantity: 5 }]);
  const all = await Promise.all(Array.from({ length: 25 }, () => reserve({ sku: 'rare', quantity: 1 })));
  const statuses = all.map((r) => r.status).sort();
  assert.equal(statuses.filter((s) => s === 201).length, 5);
  assert.equal(statuses.filter((s) => s === 409).length, 20);
  assert.equal(await available('rare'), 0);
  assert.equal((await call('GET', '/v1/reservations?limit=100')).json.data.length, 5);
});

test('owner isolation: other users get 404 and nothing changes', async (t) => {
  const { reserve, call, available } = await boot(t);
  const mine = (await reserve({ sku: 'lamp', quantity: 2 })).json;
  assert.equal((await call('GET', `/v1/reservations/${mine.id}`, { token: 'tok_bo' })).status, 404);
  assert.equal((await call('POST', `/v1/reservations/${mine.id}/cancel`, { token: 'tok_bo' })).status, 404);
  assert.deepEqual((await call('GET', '/v1/reservations', { token: 'tok_bo' })).json.data, []);
  assert.equal((await call('GET', `/v1/reservations/${mine.id}`)).json.status, 'active');
  assert.equal(await available(), 6);
});

test('cancel restores stock exactly once, even when repeated or concurrent', async (t) => {
  const { reserve, call, available } = await boot(t);
  const r = (await reserve({ sku: 'lamp', quantity: 4 })).json;
  assert.equal(await available(), 4);
  const results = await Promise.all(Array.from({ length: 6 }, () => call('POST', `/v1/reservations/${r.id}/cancel`)));
  assert.ok(results.every((x) => x.status === 200 && x.json.status === 'cancelled'));
  assert.equal(await available(), 8);
  const again = await call('POST', `/v1/reservations/${r.id}/cancel`);
  assert.equal(again.json.status, 'cancelled');
  assert.equal(await available(), 8);
  assert.equal((await call('POST', '/v1/reservations/9999/cancel')).status, 404);
});

test('invariant: available + active reservations = total after a mixed workload', async (t) => {
  const { reserve, call, db } = await boot(t, [{ sku: 'a', name: 'A', quantity: 20 }]);
  const made = [];
  for (let i = 0; i < 8; i++) made.push((await reserve({ sku: 'a', quantity: 1 + (i % 3) })).json);
  for (const r of made.filter((_, i) => i % 2 === 0)) await call('POST', `/v1/reservations/${r.id}/cancel`);
  await Promise.all(Array.from({ length: 10 }, () => reserve({ sku: 'a', quantity: 5 })));
  const active = (await call('GET', '/v1/reservations?limit=100')).json.data.filter((r) => r.status === 'active').reduce((n, r) => n + r.quantity, 0);
  const available = (await call('GET', '/v1/items')).json.data.find((i) => i.sku === 'a').available;
  assert.equal(available + active, 20);
  assert.ok(available >= 0);
  void db;
});

test('items are paginated by sku with an opaque cursor', async (t) => {
  const items = Array.from({ length: 5 }, (_, i) => ({ sku: `s${i}`, name: `Item ${i}`, quantity: 1 }));
  const { call } = await boot(t, items);
  const seen = [];
  let after = '';
  for (let guard = 0; guard < 10; guard++) {
    const page = await call('GET', `/v1/items?limit=2${after ? `&after=${after}` : ''}`);
    assert.equal(page.status, 200);
    assert.ok(page.json.data.length <= 2);
    seen.push(...page.json.data.map((i) => i.sku));
    if (!page.json.nextCursor) break;
    after = page.json.nextCursor;
  }
  assert.deepEqual(seen, ['s0', 's1', 's2', 's3', 's4']);
  for (const q of ['limit=0', 'limit=101', 'limit=abc', 'after=%%%', 'after=bm90LWpzb24']) {
    assert.equal((await call('GET', `/v1/items?${q}`)).status, 400, q);
  }
});

test('reservation list is scoped to the caller and paginated by id', async (t) => {
  const { reserve, call } = await boot(t, [{ sku: 'lamp', name: 'Lamp', quantity: 50 }]);
  for (let i = 0; i < 5; i++) await reserve({ sku: 'lamp', quantity: 1 });
  await reserve({ sku: 'lamp', quantity: 1 }, { token: 'tok_bo' });
  const p1 = await call('GET', '/v1/reservations?limit=3');
  assert.equal(p1.json.data.length, 3);
  assert.ok(p1.json.nextCursor);
  const p2 = await call('GET', `/v1/reservations?limit=3&after=${p1.json.nextCursor}`);
  assert.equal(p2.json.data.length, 2);
  assert.equal(p2.json.nextCursor, null);
  const ids = [...p1.json.data, ...p2.json.data].map((r) => r.id);
  assert.deepEqual(ids, [...ids].sort((a, b) => a - b));
  assert.equal((await call('GET', '/v1/reservations', { token: 'tok_bo' })).json.data.length, 1);
});

test('errors never leak internals', async (t) => {
  const { call } = await boot(t);
  const r = await call('GET', '/v1/reservations/abc');
  assert.equal(r.status, 404);
  assert.doesNotMatch(JSON.stringify(r.json), /SQLITE|at .*\.mjs|stack/i);
});
