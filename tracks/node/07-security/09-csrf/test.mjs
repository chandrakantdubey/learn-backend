import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import http from 'node:http';
import { load } from '../../../../tools/load.mjs';
const { csrfToken, verifyCsrfToken, checkProvenance, csrfProtect } = await load(import.meta.url);

const allowedOrigins = ['https://app.example.com', 'http://localhost:3000'];
const secret = 'test-secret';
const hmac = (s, key = secret) => createHmac('sha256', key).update(s).digest('hex');

test('csrfToken is the hex HMAC-SHA256 of the session id', () => {
  assert.equal(csrfToken('sess-1', secret), hmac('sess-1'));
  assert.equal(csrfToken('sess-1', 's3cret'), '042198485d24700c47d09a4aa8ab5303aec8814ef6d855c399b3f0e68a8ab890');
  assert.notEqual(csrfToken('sess-2', secret), csrfToken('sess-1', secret));
});

test('verifyCsrfToken accepts only the token of that session and secret', () => {
  const good = csrfToken('sess-1', secret);
  assert.equal(verifyCsrfToken('sess-1', good, secret), true);
  assert.equal(verifyCsrfToken('sess-2', good, secret), false);
  assert.equal(verifyCsrfToken('sess-1', good, 'other'), false);
  assert.equal(verifyCsrfToken('sess-1', good.toUpperCase(), secret), false);
  assert.equal(verifyCsrfToken('sess-1', good.slice(0, -1), secret), false);
  assert.equal(verifyCsrfToken('sess-1', good + '0', secret), false);
});

test('verifyCsrfToken never throws on bad input', () => {
  for (const bad of [undefined, null, '', 42, {}, ['x'], 'é'.repeat(32)]) {
    assert.equal(verifyCsrfToken('sess-1', bad, secret), false);
  }
});

const check = (method, headers) => checkProvenance({ method, headers }, { allowedOrigins });

test('safe methods pass without any header, in any case', () => {
  for (const m of ['GET', 'HEAD', 'OPTIONS', 'get']) {
    assert.deepEqual(check(m, {}), { ok: true, reason: 'safe_method' });
  }
  assert.deepEqual(check('GET', { 'sec-fetch-site': 'cross-site' }), { ok: true, reason: 'safe_method' });
});

test('Sec-Fetch-Site decides when present', () => {
  assert.deepEqual(check('POST', { 'sec-fetch-site': 'same-origin' }), { ok: true, reason: 'fetch_metadata' });
  assert.deepEqual(check('delete', { 'sec-fetch-site': 'none' }), { ok: true, reason: 'fetch_metadata' });
  assert.deepEqual(check('POST', { 'sec-fetch-site': 'cross-site' }), { ok: false, reason: 'cross_site' });
  assert.deepEqual(check('POST', { 'sec-fetch-site': 'same-site' }), { ok: false, reason: 'cross_site' });
  assert.deepEqual(check('POST', { 'sec-fetch-site': '' }), { ok: false, reason: 'cross_site' });
  // A cross-site verdict is not rescued by an allowed Origin or Referer.
  assert.deepEqual(
    check('POST', { 'sec-fetch-site': 'cross-site', origin: 'https://app.example.com', referer: 'https://app.example.com/' }),
    { ok: false, reason: 'cross_site' },
  );
});

test('Origin is compared to the allowlist when there is no fetch metadata', () => {
  assert.deepEqual(check('POST', { origin: 'https://app.example.com' }), { ok: true, reason: 'origin' });
  assert.deepEqual(check('PUT', { origin: 'http://localhost:3000' }), { ok: true, reason: 'origin' });
  for (const origin of ['https://evil.example', 'null', '', 'https://app.example.com.evil.example', 'http://app.example.com', 'https://APP.example.com', 'https://app.example.com/']) {
    assert.deepEqual(check('POST', { origin }), { ok: false, reason: 'origin_not_allowed' }, origin);
  }
  // A bad Origin is not rescued by a good Referer.
  assert.deepEqual(check('POST', { origin: 'null', referer: 'https://app.example.com/form' }), { ok: false, reason: 'origin_not_allowed' });
});

test('Referer is parsed to an origin when Origin is absent', () => {
  assert.deepEqual(check('POST', { referer: 'https://app.example.com/settings?tab=1#x' }), { ok: true, reason: 'referer' });
  assert.deepEqual(check('POST', { referer: 'HTTPS://App.Example.com:443/x' }), { ok: true, reason: 'referer' });
  assert.deepEqual(check('POST', { referer: 'http://localhost:3000/' }), { ok: true, reason: 'referer' });
  for (const referer of [
    'https://evil.example/',
    'https://app.example.com.evil.example/',
    'https://app.example.com@evil.example/',
    'https://evil.example/https://app.example.com/',
    'https://app.example.com:8443/',
    'http://localhost:3001/',
    'not a url',
    '',
    'ftp://app.example.com/',
    'javascript:alert(1)',
  ]) {
    assert.deepEqual(check('POST', { referer }), { ok: false, reason: 'referer_not_allowed' }, referer);
  }
});

test('a request with no provenance headers is rejected', () => {
  assert.deepEqual(check('POST', {}), { ok: false, reason: 'no_provenance' });
  assert.deepEqual(check('PATCH', { cookie: 'sid=abc' }), { ok: false, reason: 'no_provenance' });
});

// ---- middleware over a real HTTP server on an ephemeral port ----

const sessions = { abc: 'sess-abc', def: 'sess-def' };
const getSessionId = (req) => sessions[/(?:^|;\s*)sid=([^;]*)/.exec(req.headers.cookie ?? '')?.[1]];
const calls = [];
const app = (req, res) => {
  calls.push(req.method);
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end(`ok:${req.body ?? ''}`);
};

const sockets = new Set();
const servers = [];
function listen(handler) {
  const server = http.createServer(handler);
  server.on('connection', (socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  });
  servers.push(server);
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
}
after(async () => {
  for (const socket of sockets) socket.destroy();
  await Promise.all(servers.map((s) => new Promise((resolve) => (s.listening ? s.close(resolve) : resolve()))));
});

function send(port, { method = 'POST', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: '/transfer', headers: { connection: 'close', ...headers }, agent: false }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (c) => (text += c));
      res.on('end', () => resolve({ status: res.statusCode, type: res.headers['content-type'], text }));
    });
    req.on('error', reject);
    req.end(body);
  });
}

const sameOrigin = { 'sec-fetch-site': 'same-origin', cookie: 'sid=abc' };
const good = csrfToken('sess-abc', secret);
const reasonOf = (r) => JSON.parse(r.text).reason;

test('provenance only: cross-site is rejected with a JSON 403 and the handler is not called', async () => {
  const port = await listen(csrfProtect(app, { allowedOrigins }));
  calls.length = 0;
  const bad = await send(port, { headers: { 'sec-fetch-site': 'cross-site', cookie: 'sid=abc' } });
  assert.equal(bad.status, 403);
  assert.match(bad.type, /^application\/json/);
  assert.deepEqual(JSON.parse(bad.text), { error: 'csrf', reason: 'cross_site' });
  assert.equal((await send(port, { headers: { origin: 'null' } })).status, 403);
  assert.equal(reasonOf(await send(port, {})), 'no_provenance');
  assert.deepEqual(calls, []);

  const ok = await send(port, { headers: sameOrigin });
  assert.equal(ok.status, 200);
  assert.equal((await send(port, { headers: { origin: 'https://app.example.com' } })).status, 200);
  assert.equal((await send(port, { headers: { referer: 'https://app.example.com/page' } })).status, 200);
  assert.deepEqual(calls, ['POST', 'POST', 'POST']);
});

test('safe methods reach the handler without a token', async () => {
  const port = await listen(csrfProtect(app, { allowedOrigins, secret, getSessionId }));
  const res = await send(port, { method: 'GET', headers: { cookie: 'sid=abc' } });
  assert.equal(res.status, 200);
});

test('with a secret, a token is required even for same-origin requests', async () => {
  const port = await listen(csrfProtect(app, { allowedOrigins, secret, getSessionId }));
  calls.length = 0;
  assert.equal(reasonOf(await send(port, { headers: sameOrigin })), 'token_missing');
  assert.equal(reasonOf(await send(port, { headers: { ...sameOrigin, 'x-csrf-token': 'nope' } })), 'token_invalid');
  assert.equal(reasonOf(await send(port, { headers: { ...sameOrigin, 'x-csrf-token': '' } })), 'token_invalid');
  assert.equal(reasonOf(await send(port, { headers: { ...sameOrigin, 'x-csrf-token': csrfToken('sess-def', secret) } })), 'token_invalid');
  assert.equal(reasonOf(await send(port, { headers: { ...sameOrigin, 'x-csrf-token': csrfToken('sess-abc', 'other') } })), 'token_invalid');
  assert.deepEqual(calls, []);
});

test('the token is accepted from the X-CSRF-Token header', async () => {
  const port = await listen(csrfProtect(app, { allowedOrigins, secret, getSessionId }));
  const res = await send(port, { headers: { ...sameOrigin, 'x-csrf-token': good }, method: 'DELETE' });
  assert.equal(res.status, 200);
});

test('a missing or unknown session is rejected even with a token that would verify', async () => {
  const port = await listen(csrfProtect(app, { allowedOrigins, secret, getSessionId }));
  const headers = { 'sec-fetch-site': 'same-origin', 'x-csrf-token': good };
  assert.equal(reasonOf(await send(port, { headers })), 'session_missing');
  assert.equal(reasonOf(await send(port, { headers: { ...headers, cookie: 'sid=unknown' } })), 'session_missing');
});

test('provenance is checked before the token', async () => {
  const port = await listen(csrfProtect(app, { allowedOrigins, secret, getSessionId }));
  const res = await send(port, { headers: { 'sec-fetch-site': 'cross-site', cookie: 'sid=abc', 'x-csrf-token': good } });
  assert.equal(reasonOf(res), 'cross_site');
});

const form = { 'content-type': 'application/x-www-form-urlencoded' };

test('the token is accepted from a _csrf form field and the body stays readable', async () => {
  const port = await listen(csrfProtect(app, { allowedOrigins, secret, getSessionId }));
  const body = `amount=10&_csrf=${good}&to=bob`;
  const res = await send(port, { headers: { ...sameOrigin, ...form }, body });
  assert.equal(res.status, 200);
  assert.equal(res.text, `ok:${body}`);
});

test('form field problems are rejected', async () => {
  const port = await listen(csrfProtect(app, { allowedOrigins, secret, getSessionId }));
  const h = { ...sameOrigin, ...form };
  assert.equal(reasonOf(await send(port, { headers: h, body: 'amount=10' })), 'token_missing');
  assert.equal(reasonOf(await send(port, { headers: h, body: '' })), 'token_missing');
  assert.equal(reasonOf(await send(port, { headers: h, body: '_csrf=wrong' })), 'token_invalid');
  assert.equal(reasonOf(await send(port, { headers: h, body: '_csrf=' })), 'token_invalid');
  // Other content types are not searched for a field.
  const json = await send(port, { headers: { ...sameOrigin, 'content-type': 'application/json' }, body: JSON.stringify({ _csrf: good }) });
  assert.equal(reasonOf(json), 'token_missing');
});

test('when the header is present the form field is ignored', async () => {
  const port = await listen(csrfProtect(app, { allowedOrigins, secret, getSessionId }));
  const res = await send(port, { headers: { ...sameOrigin, ...form, 'x-csrf-token': 'wrong' }, body: `_csrf=${good}` });
  assert.equal(reasonOf(res), 'token_invalid');
});

test('an oversized form body gets 413 and the handler is not called', async () => {
  const port = await listen(csrfProtect(app, { allowedOrigins, secret, getSessionId }));
  calls.length = 0;
  const res = await send(port, { headers: { ...sameOrigin, ...form }, body: `_csrf=${good}&pad=${'a'.repeat(70 * 1024)}` });
  assert.equal(res.status, 413);
  assert.deepEqual(JSON.parse(res.text), { error: 'body_too_large' });
  assert.deepEqual(calls, []);
});

test('an async handler is awaited', async () => {
  const slow = async (req, res) => {
    await new Promise((r) => setTimeout(r, 5));
    res.writeHead(200);
    res.end('slow');
  };
  const port = await listen(csrfProtect(slow, { allowedOrigins, secret, getSessionId }));
  const res = await send(port, { headers: { ...sameOrigin, 'x-csrf-token': good } });
  assert.equal(res.text, 'slow');
});
