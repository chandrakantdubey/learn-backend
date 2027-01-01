import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { load } from '../../../../tools/load.mjs';
const { HttpError, readJsonBody } = await load(import.meta.url);

async function start(t, options) {
  const server = http.createServer(async (req, res) => {
    try {
      const body = await readJsonBody(req, options);
      res.writeHead(200, { 'Content-Type': 'application/json', Connection: 'close' });
      res.end(JSON.stringify({ got: body }));
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      res.writeHead(status, { 'Content-Type': 'application/json', Connection: 'close' });
      res.end(JSON.stringify({ code: err.code ?? 'internal' }));
    }
  });
  t.after(() => { server.closeAllConnections(); server.close(); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return `http://127.0.0.1:${server.address().port}`;
}

const post = (base, body, headers = { 'content-type': 'application/json' }) =>
  fetch(base, { method: 'POST', headers, body });

test('parses a JSON body, including unicode', async (t) => {
  const base = await start(t);
  const res = await post(base, JSON.stringify({ name: 'Zoë', n: [1, 2] }));
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).got, { name: 'Zoë', n: [1, 2] });
});

test('accepts content-type parameters and any casing', async (t) => {
  const base = await start(t);
  const res = await post(base, '{"a":1}', { 'content-type': 'Application/JSON; charset=utf-8' });
  assert.equal(res.status, 200);
});

test('rejects other content types with 415', async (t) => {
  const base = await start(t);
  for (const type of ['text/plain', 'application/x-www-form-urlencoded', 'application/jsonx']) {
    const res = await post(base, '{"a":1}', { 'content-type': type });
    assert.equal(res.status, 415, type);
    assert.equal((await res.json()).code, 'unsupported_media_type');
  }
  const none = await fetch(base, { method: 'POST', body: new Uint8Array([123, 125]) });
  assert.equal(none.status, 415);
});

test('rejects invalid JSON with 400 invalid_json', async (t) => {
  const base = await start(t);
  const res = await post(base, '{"a":');
  assert.equal(res.status, 400);
  assert.equal((await res.json()).code, 'invalid_json');
});

test('rejects an empty body with 400 empty_body', async (t) => {
  const base = await start(t);
  const res = await post(base, '');
  assert.equal(res.status, 400);
  assert.equal((await res.json()).code, 'empty_body');
});

test('rejects bodies over the limit with 413 (declared length)', async (t) => {
  const base = await start(t, { limit: 100 });
  const res = await post(base, JSON.stringify({ pad: 'x'.repeat(500) }));
  assert.equal(res.status, 413);
  assert.equal((await res.json()).code, 'payload_too_large');
});

test('enforces the limit on a streamed body with no Content-Length', async (t) => {
  const base = await start(t, { limit: 1000 });
  const stream = new ReadableStream({
    pull(controller) { controller.enqueue(new TextEncoder().encode('x'.repeat(400))); },
  });
  const res = await fetch(base, { method: 'POST', headers: { 'content-type': 'application/json' }, body: stream, duplex: 'half' }).catch((e) => e);
  // The server must stop reading once the limit is exceeded and answer 413.
  assert.equal(res.status, 413);
});

test('a body exactly at the limit is accepted', async (t) => {
  const payload = JSON.stringify({ k: 'v' });
  const base = await start(t, { limit: Buffer.byteLength(payload) });
  const res = await post(base, payload);
  assert.equal(res.status, 200);
});

test('valid JSON that is not an object is returned as-is', async (t) => {
  const base = await start(t);
  const res = await post(base, '[1,2]');
  assert.deepEqual((await res.json()).got, [1, 2]);
});
