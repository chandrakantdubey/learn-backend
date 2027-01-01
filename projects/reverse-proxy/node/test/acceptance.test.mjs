import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { createHash } from 'node:crypto';
import { loadProject } from '../../../../tools/project.mjs';
const { createProxy } = await loadProject(import.meta.url);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const closers = [];
after(() => { for (const c of closers) c(); });

function track(server) {
  const sockets = new Set();
  server.on('connection', (s) => { sockets.add(s); s.on('close', () => sockets.delete(s)); });
  closers.push(() => { for (const s of sockets) s.destroy(); server.close(); });
}

// A backend whose behaviour the tests control.
async function backend(name, handler) {
  const state = { name, hits: 0, requests: [], mode: 'ok' };
  const server = http.createServer((req, res) => {
    state.hits++;
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const record = { method: req.method, url: req.url, headers: req.headers, body: Buffer.concat(chunks), remote: req.socket.remoteAddress };
      state.requests.push(record);
      if (state.mode === 'down') return req.socket.destroy();
      if (state.mode === 'hang') return undefined;
      if (state.mode === '503') { res.writeHead(503, { 'content-type': 'text/plain' }); return res.end('unavailable'); }
      if (handler) return handler(req, res, record, state);
      res.writeHead(200, { 'content-type': 'application/json', 'x-backend': name });
      return res.end(JSON.stringify({ backend: name, method: req.method, url: req.url, headers: req.headers, body: record.body.toString() }));
    });
  });
  track(server);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  state.port = server.address().port;
  state.url = `http://127.0.0.1:${state.port}`;
  return state;
}

async function deadUrl() {
  const s = net.createServer();
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const port = s.address().port;
  await new Promise((r) => s.close(r));
  return `http://127.0.0.1:${port}`;
}

async function startProxy(targets, options = {}) {
  const clock = { t: 1_000_000 };
  const proxy = createProxy({ targets, now: () => clock.t, timeoutMs: 400, ...options });
  track(proxy.server);
  await new Promise((r) => proxy.server.listen(0, '127.0.0.1', r));
  return { ...proxy, port: proxy.server.address().port, clock };
}

function request(port, { method = 'GET', path = '/', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path, headers, agent: false }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, rawHeaders: res.rawHeaders, body: Buffer.concat(chunks), complete: res.complete }));
      res.on('error', reject);
      res.on('aborted', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks), complete: false }));
    });
    req.on('error', reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}
const json = (r) => JSON.parse(r.body.toString());

// ------------------------------------------------------------------ construction

test('invalid targets are rejected', () => {
  for (const targets of [[], undefined, 'http://a.test', ['not a url'], ['https://secure.test'], ['ftp://x.test'], ['http://ok.test', '']]) {
    assert.throws(() => createProxy({ targets }), TypeError, JSON.stringify(targets));
  }
});

// ------------------------------------------------------------------ balancing and forwarding

test('round robin: requests rotate across backends in order', async () => {
  const [a, b, c] = await Promise.all(['a', 'b', 'c'].map((n) => backend(n)));
  const proxy = await startProxy([a.url, b.url, c.url]);
  const seen = [];
  for (let i = 0; i < 7; i++) seen.push((await request(proxy.port)).headers['x-backend']);
  assert.deepEqual(seen, ['a', 'b', 'c', 'a', 'b', 'c', 'a']);
});

test('concurrent requests are spread evenly', async () => {
  const [a, b] = await Promise.all(['a', 'b'].map((n) => backend(n)));
  const proxy = await startProxy([a.url, b.url]);
  await Promise.all(Array.from({ length: 40 }, () => request(proxy.port)));
  assert.equal(a.hits, 20);
  assert.equal(b.hits, 20);
});

test('method, path, query, body and status are forwarded', async () => {
  const a = await backend('a', (req, res, rec) => { res.writeHead(201, { 'content-type': 'text/plain', location: '/made/1' }); res.end(`got ${rec.body.length} bytes`); });
  const proxy = await startProxy([a.url]);
  const r = await request(proxy.port, { method: 'POST', path: '/orders/1?x=1&y=%20z', headers: { 'content-type': 'application/json' }, body: '{"hello":"world"}' });
  assert.equal(r.status, 201);
  assert.equal(r.headers.location, '/made/1');
  assert.equal(r.body.toString(), 'got 17 bytes');
  assert.deepEqual([a.requests[0].method, a.requests[0].url, a.requests[0].body.toString()], ['POST', '/orders/1?x=1&y=%20z', '{"hello":"world"}']);
});

test('upstream status codes and bodies pass through unchanged (404, 500)', async () => {
  const a = await backend('a', (req, res) => { const code = req.url === '/missing' ? 404 : 500; res.writeHead(code, { 'content-type': 'text/plain' }); res.end(`status ${code}`); });
  const proxy = await startProxy([a.url]);
  assert.deepEqual([(await request(proxy.port, { path: '/missing' })).status, (await request(proxy.port, { path: '/boom' })).body.toString()], [404, 'status 500']);
  assert.deepEqual(proxy.pool.status().map((s) => s.failures), [0], '404 and 500 are not health failures');
});

test('HEAD requests keep the content length and have no body', async () => {
  const a = await backend('a', (req, res) => { res.writeHead(200, { 'content-length': '1234' }); res.end(); });
  const proxy = await startProxy([a.url]);
  const r = await request(proxy.port, { method: 'HEAD' });
  assert.equal(r.status, 200);
  assert.equal(r.headers['content-length'], '1234');
  assert.equal(r.body.length, 0);
});

test('large bodies are streamed intact in both directions', async () => {
  const payload = Buffer.alloc(6 * 1024 * 1024);
  for (let i = 0; i < payload.length; i++) payload[i] = (i * 31 + (i >> 8)) & 255;
  const hash = createHash('sha256').update(payload).digest('hex');
  const a = await backend('a', (req, res, rec) => { res.writeHead(200, { 'x-hash': createHash('sha256').update(rec.body).digest('hex') }); res.end(rec.body); });
  const proxy = await startProxy([a.url], { timeoutMs: 5000 });
  const r = await request(proxy.port, { method: 'PUT', path: '/blob', body: payload });
  assert.equal(r.headers['x-hash'], hash);
  assert.equal(createHash('sha256').update(r.body).digest('hex'), hash);
});

test('responses stream: the first chunk arrives long before the backend finishes', async () => {
  const a = await backend('a', async (req, res) => {
    res.writeHead(200, { 'content-type': 'text/plain' });
    for (const part of ['one ', 'two ', 'three']) { res.write(part); await sleep(150); }
    res.end();
  });
  const proxy = await startProxy([a.url]);
  const started = Date.now();
  const firstChunkAt = await new Promise((resolve, reject) => {
    const req = http.get({ host: '127.0.0.1', port: proxy.port, agent: false }, (res) => {
      res.once('data', () => resolve(Date.now() - started));
      res.resume();
    });
    req.on('error', reject);
  });
  assert.ok(firstChunkAt < 120, `first chunk after ${firstChunkAt} ms`);
});

// ------------------------------------------------------------------ headers

test('hop-by-hop request headers are removed, including ones named by Connection', async () => {
  const a = await backend('a');
  const proxy = await startProxy([a.url]);
  await request(proxy.port, { headers: { connection: 'keep-alive, x-secret', 'keep-alive': 'timeout=5', 'x-secret': 'hide-me', te: 'trailers', 'proxy-authorization': 'Basic abc', upgrade: 'h2c', 'x-custom': 'keep-me', accept: 'text/plain' } });
  const h = a.requests[0].headers;
  for (const name of ['keep-alive', 'x-secret', 'te', 'proxy-authorization', 'upgrade']) assert.equal(h[name], undefined, name);
  assert.equal(h['x-custom'], 'keep-me');
  assert.equal(h.accept, 'text/plain');
});

test('hop-by-hop response headers are removed; Set-Cookie repeats survive', async () => {
  const a = await backend('a', (req, res) => {
    res.setHeader('Connection', 'x-private');
    res.setHeader('X-Private', 'secret');
    res.setHeader('Keep-Alive', 'timeout=5');
    res.setHeader('Set-Cookie', ['a=1; HttpOnly', 'b=2; Secure']);
    res.setHeader('X-Public', 'yes');
    res.end('ok');
  });
  const proxy = await startProxy([a.url]);
  const r = await request(proxy.port);
  assert.equal(r.headers['x-private'], undefined);
  assert.equal(r.headers['keep-alive'], undefined);
  assert.equal(r.headers['x-public'], 'yes');
  assert.deepEqual(r.headers['set-cookie'], ['a=1; HttpOnly', 'b=2; Secure']);
});

test('Host is rewritten to the backend; forwarding headers describe the client', async () => {
  const a = await backend('a');
  const proxy = await startProxy([a.url]);
  await request(proxy.port, { headers: { host: 'shop.example.com', via: '1.0 edge' } });
  const h = a.requests[0].headers;
  assert.equal(h.host, `127.0.0.1:${a.port}`);
  assert.equal(h['x-forwarded-host'], 'shop.example.com');
  assert.equal(h['x-forwarded-proto'], 'http');
  assert.equal(h['x-forwarded-for'], '127.0.0.1');
  assert.equal(h.via, '1.0 edge, 1.1 proxy');
  const r = await request(proxy.port);
  assert.equal(r.headers.via, '1.1 proxy');
});

test('a spoofed X-Forwarded-For is replaced unless the proxy is told to trust it', async () => {
  const a = await backend('a');
  const strict = await startProxy([a.url]);
  await request(strict.port, { headers: { 'x-forwarded-for': '6.6.6.6' } });
  assert.equal(a.requests[0].headers['x-forwarded-for'], '127.0.0.1');
  const trusting = await startProxy([a.url], { trustForwarded: true });
  await request(trusting.port, { headers: { 'x-forwarded-for': '6.6.6.6, 7.7.7.7' } });
  assert.equal(a.requests[1].headers['x-forwarded-for'], '6.6.6.6, 7.7.7.7, 127.0.0.1');
});

test('X-Request-Id: generated, preserved when valid, replaced when invalid, echoed to the client', async () => {
  const a = await backend('a');
  const proxy = await startProxy([a.url]);
  const generated = await request(proxy.port);
  assert.match(generated.headers['x-request-id'], /^[A-Za-z0-9_-]{16,64}$/);
  assert.equal(a.requests[0].headers['x-request-id'], generated.headers['x-request-id']);
  const kept = await request(proxy.port, { headers: { 'x-request-id': 'req-123_ABC' } });
  assert.equal(kept.headers['x-request-id'], 'req-123_ABC');
  const bad = await request(proxy.port, { headers: { 'x-request-id': 'has spaces & junk' } });
  assert.match(bad.headers['x-request-id'], /^[A-Za-z0-9_-]{16,64}$/);
  assert.notEqual(generated.headers['x-request-id'], (await request(proxy.port)).headers['x-request-id']);
});

// ------------------------------------------------------------------ failures

test('a dead backend gives 502 with a JSON error', async () => {
  const proxy = await startProxy([await deadUrl()]);
  const r = await request(proxy.port);
  assert.equal(r.status, 502);
  assert.equal(json(r).error.code, 'bad_gateway');
  assert.match(r.headers['content-type'], /json/);
});

test('a backend that never answers gives 504 after the timeout', async () => {
  const a = await backend('a');
  a.mode = 'hang';
  const proxy = await startProxy([a.url], { timeoutMs: 150 });
  const started = Date.now();
  const r = await request(proxy.port, { method: 'POST', body: 'x' });
  assert.equal(r.status, 504);
  assert.equal(json(r).error.code, 'gateway_timeout');
  assert.ok(Date.now() - started < 1500);
});

test('GET is retried on another backend; POST is not', async () => {
  const dead = await deadUrl();
  const good = await backend('good');
  const proxy = await startProxy([dead, good.url], { failureThreshold: 100 });
  const get = await request(proxy.port);
  assert.equal(get.status, 200);
  assert.equal(get.headers['x-backend'], 'good');
  const proxy2 = await startProxy([dead, good.url], { failureThreshold: 100 });
  const post = await request(proxy2.port, { method: 'POST', body: 'payload' });
  assert.equal(post.status, 502, 'the POST must not be replayed on the healthy backend');
  assert.equal(good.hits, 1, 'only the earlier GET reached the good backend');
});

test('maxRetries bounds the number of extra attempts', async () => {
  const dead1 = await deadUrl();
  const dead2 = await deadUrl();
  const good = await backend('good');
  const none = await startProxy([dead1, dead2, good.url], { maxRetries: 0, failureThreshold: 100 });
  assert.equal((await request(none.port)).status, 502);
  const one = await startProxy([dead1, dead2, good.url], { maxRetries: 1, failureThreshold: 100 });
  assert.equal((await request(one.port)).status, 502);
  const two = await startProxy([dead1, dead2, good.url], { maxRetries: 2, failureThreshold: 100 });
  assert.equal((await request(two.port)).status, 200);
});

test('an upstream 503 on a GET is retried elsewhere; with nowhere to go the 503 is returned', async () => {
  const sick = await backend('sick');
  sick.mode = '503';
  const good = await backend('good');
  const proxy = await startProxy([sick.url, good.url]);
  const r = await request(proxy.port);
  assert.deepEqual([r.status, r.headers['x-backend']], [200, 'good']);
  const alone = await startProxy([sick.url]);
  const r2 = await request(alone.port);
  assert.equal(r2.status, 503);
  assert.equal(r2.body.toString(), 'unavailable');
});

test('a backend that dies mid-response breaks the client connection instead of faking success', async () => {
  const a = await backend('a', (req, res) => { res.writeHead(200, { 'content-length': '1000' }); res.write('partial'); setTimeout(() => req.socket.destroy(), 30); });
  const proxy = await startProxy([a.url]);
  const outcome = await request(proxy.port).then((r) => ({ complete: r.complete, length: r.body.length }), () => ({ complete: false, length: 0 }));
  assert.equal(outcome.complete, false);
  assert.ok(outcome.length < 1000);
});

// ------------------------------------------------------------------ passive health checking

test('consecutive failures eject a backend; traffic moves to the others', async () => {
  const bad = await backend('bad');
  bad.mode = 'down';
  const good = await backend('good');
  const proxy = await startProxy([bad.url, good.url], { maxRetries: 0, failureThreshold: 3 });
  const statuses = [];
  for (let i = 0; i < 6; i++) statuses.push((await request(proxy.port)).status);
  assert.deepEqual(statuses, [502, 200, 502, 200, 502, 200]);
  const [s0, s1] = proxy.pool.status();
  assert.deepEqual([s0.healthy, s0.failures, s0.ejectedUntil], [false, 3, proxy.clock.t + 10_000]);
  assert.deepEqual([s1.healthy, s1.failures, s1.ejectedUntil], [true, 0, null]);
  const hitsBefore = bad.hits;
  for (let i = 0; i < 6; i++) assert.equal((await request(proxy.port)).status, 200);
  assert.equal(bad.hits, hitsBefore, 'an ejected backend receives no traffic');
  assert.equal(good.hits, 3 + 6);
});

test('a success in between resets the failure counter', async () => {
  const flaky = await backend('flaky');
  const other = await backend('other');
  const proxy = await startProxy([flaky.url, other.url], { maxRetries: 0, failureThreshold: 2 });
  for (const mode of ['down', 'ok', 'down', 'ok', 'down']) {
    flaky.mode = mode;
    await request(proxy.port);
    await request(proxy.port);
  }
  assert.equal(proxy.pool.status()[0].healthy, true);
});

test('after the cooldown a backend is tried again: failure re-ejects at once, success restores it', async () => {
  const flaky = await backend('flaky');
  flaky.mode = 'down';
  const good = await backend('good');
  const proxy = await startProxy([flaky.url, good.url], { maxRetries: 0, failureThreshold: 2, cooldownMs: 5000 });
  for (let i = 0; i < 4; i++) await request(proxy.port);
  assert.equal(proxy.pool.status()[0].healthy, false);

  proxy.clock.t += 4999;
  assert.equal(proxy.pool.status()[0].healthy, false);
  proxy.clock.t += 1;
  assert.equal(proxy.pool.status()[0].healthy, true, 'eligible again after the cooldown');
  const before = flaky.hits;
  const statuses = [(await request(proxy.port)).status, (await request(proxy.port)).status];
  assert.deepEqual(statuses.sort(), [200, 502]);
  assert.equal(flaky.hits, before + 1);
  assert.equal(proxy.pool.status()[0].healthy, false, 'a single failure re-ejects it');
  assert.equal(proxy.pool.status()[0].ejectedUntil, proxy.clock.t + 5000);

  flaky.mode = 'ok';
  proxy.clock.t += 5000;
  for (let i = 0; i < 4; i++) await request(proxy.port);
  const [s0] = proxy.pool.status();
  assert.deepEqual([s0.healthy, s0.failures], [true, 0]);
});

test('when every backend is ejected the proxy answers 503 without contacting any', async () => {
  const a = await backend('a');
  a.mode = 'down';
  const b = await backend('b');
  b.mode = 'down';
  const proxy = await startProxy([a.url, b.url], { maxRetries: 0, failureThreshold: 1 });
  await request(proxy.port);
  await request(proxy.port);
  const hits = a.hits + b.hits;
  const r = await request(proxy.port);
  assert.equal(r.status, 503);
  assert.equal(json(r).error.code, 'no_healthy_upstream');
  assert.equal(a.hits + b.hits, hits);
});

test('upstream 5xx statuses count as failures for health, other statuses do not', async () => {
  const sick = await backend('sick');
  sick.mode = '503';
  const good = await backend('good');
  const proxy = await startProxy([sick.url, good.url], { maxRetries: 0, failureThreshold: 2 });
  for (let i = 0; i < 4; i++) await request(proxy.port);
  assert.equal(proxy.pool.status()[0].healthy, false);
});

// ------------------------------------------------------------------ disconnects

test('when the client disconnects the upstream request is cancelled', async () => {
  let upstreamClosed = false;
  const a = await backend('a', (req, res) => {
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.write('start');
    res.on('close', () => { upstreamClosed = true; });
    const timer = setInterval(() => res.write('.'), 30);
    res.on('close', () => clearInterval(timer));
  });
  const proxy = await startProxy([a.url]);
  await new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port: proxy.port, agent: false }, (res) => {
      res.once('data', () => { req.destroy(); resolve(); });
    });
    req.on('error', () => {});
  });
  for (let i = 0; i < 40 && !upstreamClosed; i++) await sleep(25);
  assert.equal(upstreamClosed, true, 'the backend must see the connection close');
});

test('a client that disconnects mid-upload does not crash the proxy', async () => {
  const a = await backend('a');
  const proxy = await startProxy([a.url]);
  await new Promise((resolve) => {
    const req = http.request({ host: '127.0.0.1', port: proxy.port, method: 'POST', agent: false, headers: { 'content-length': '1000000' } });
    req.on('error', () => resolve());
    req.write('x'.repeat(1000));
    setTimeout(() => { req.destroy(); resolve(); }, 30);
  });
  await sleep(50);
  assert.equal((await request(proxy.port)).status, 200);
});
