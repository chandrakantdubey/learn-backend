import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { createApp } = await load(import.meta.url);

async function start(t) {
  const server = createApp();
  t.after(() => server.close());
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return `http://127.0.0.1:${server.address().port}`;
}

test('GET /health', async (t) => {
  const base = await start(t);
  const res = await fetch(`${base}/health`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /^application\/json/);
  assert.deepEqual(await res.json(), { status: 'ok' });
});

test('HEAD /health has headers but no body', async (t) => {
  const base = await start(t);
  const res = await fetch(`${base}/health`, { method: 'HEAD' });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /json/);
  assert.equal(await res.text(), '');
});

test('GET /echo returns the msg param, decoded', async (t) => {
  const base = await start(t);
  const res = await fetch(`${base}/echo?msg=${encodeURIComponent('héllo wörld & co')}`);
  assert.deepEqual(await res.json(), { msg: 'héllo wörld & co' });
});

test('GET /echo without msg is a 400 with an error body', async (t) => {
  const base = await start(t);
  const res = await fetch(`${base}/echo`);
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: { code: 'missing_param', message: 'msg is required' } });
});

test('an empty msg is present, not missing', async (t) => {
  const base = await start(t);
  const res = await fetch(`${base}/echo?msg=`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { msg: '' });
});

test('unknown paths are JSON 404s', async (t) => {
  const base = await start(t);
  const res = await fetch(`${base}/nope`);
  assert.equal(res.status, 404);
  assert.match(res.headers.get('content-type'), /json/);
  assert.equal((await res.json()).error.code, 'not_found');
});

test('wrong method is 405 with an Allow header', async (t) => {
  const base = await start(t);
  const a = await fetch(`${base}/health`, { method: 'POST' });
  assert.equal(a.status, 405);
  assert.equal(a.headers.get('allow'), 'GET, HEAD');
  assert.equal((await a.json()).error.code, 'method_not_allowed');
  const b = await fetch(`${base}/echo`, { method: 'DELETE' });
  assert.equal(b.status, 405);
  assert.equal(b.headers.get('allow'), 'GET');
});

test('query strings do not affect path matching', async (t) => {
  const base = await start(t);
  assert.equal((await fetch(`${base}/health?x=1`)).status, 200);
});
