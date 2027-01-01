import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { load } from '../../../../tools/load.mjs';
const { createShutdown } = await load(import.meta.url);

async function start(t, handler) {
  const server = http.createServer(handler);
  t.after(() => { server.closeAllConnections(); server.close(); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { server, port: server.address().port, base: `http://127.0.0.1:${server.address().port}` };
}

// Resolves when the server has received a request, so a test never races the client's connect.
const arrival = (server) => new Promise((resolve) => server.once('request', () => resolve()));
const slow = (ms) => (req, res) => setTimeout(() => { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('done'); }, ms);

test('in-flight requests complete before shutdown resolves', async (t) => {
  const { server, base } = await start(t, slow(150));
  const shutdown = createShutdown(server, { timeoutMs: 5000 });
  const arrived = arrival(server);
  const inflight = fetch(`${base}/`).then(async (r) => ({ status: r.status, body: await r.text() }));
  await arrived;
  const started = performance.now();
  const result = await shutdown.run();
  assert.deepEqual(await inflight, { status: 200, body: 'done' });
  assert.equal(result.forced, false);
  assert.ok(performance.now() - started >= 50, 'must wait for the in-flight request');
});

test('new connections are refused once shutdown has begun', async (t) => {
  const { server, port, base } = await start(t, slow(100));
  const shutdown = createShutdown(server, { timeoutMs: 5000 });
  const arrived = arrival(server);
  const inflight = fetch(`${base}/`).then((r) => r.text());
  await arrived;
  const p = shutdown.run();
  assert.equal(shutdown.isShuttingDown, true);
  await new Promise((r) => setTimeout(r, 10));
  const refused = await new Promise((resolve) => {
    const s = net.connect(port, '127.0.0.1');
    s.on('connect', () => { s.destroy(); resolve(false); });
    s.on('error', () => resolve(true));
  });
  assert.equal(refused, true);
  await p;
  await inflight;
});

test('idle keep-alive connections do not delay shutdown', async (t) => {
  const { server, port } = await start(t, (req, res) => { res.end('hi'); });
  await new Promise((resolve) => {
    const s = net.connect(port, '127.0.0.1');
    s.on('data', () => resolve()); // response received; connection stays open (keep-alive)
    s.write('GET / HTTP/1.1\r\nHost: x\r\nConnection: keep-alive\r\n\r\n');
    t.after(() => s.destroy());
  });
  const started = performance.now();
  const result = await createShutdown(server, { timeoutMs: 5000 }).run();
  assert.equal(result.forced, false);
  assert.ok(performance.now() - started < 1000, 'shutdown waited for an idle connection');
});

test('a stuck request is cut off at the deadline and reported as forced', async (t) => {
  const { server, base } = await start(t, () => { /* never responds */ });
  const shutdown = createShutdown(server, { timeoutMs: 100 });
  const arrived = arrival(server);
  const stuck = fetch(`${base}/`).then(() => 'responded', () => 'aborted');
  await arrived;
  const started = performance.now();
  const result = await shutdown.run();
  assert.equal(result.forced, true);
  assert.ok(performance.now() - started < 2000);
  assert.equal(await stuck, 'aborted');
});

test('onClose runs after the server has drained, and also when forced', async (t) => {
  const order = [];
  const { server, base } = await start(t, (req, res) => setTimeout(() => { order.push('response'); res.end('x'); }, 50));
  const shutdown = createShutdown(server, { onClose: async () => { order.push('onClose'); } });
  const arrived = arrival(server);
  const p = fetch(`${base}/`).then((r) => r.text());
  await arrived;
  await shutdown.run();
  await p;
  assert.deepEqual(order, ['response', 'onClose']);

  const forcedOrder = [];
  const second = await start(t, () => {});
  const sd = createShutdown(second.server, { timeoutMs: 50, onClose: async () => { forcedOrder.push('onClose'); } });
  const secondArrived = arrival(second.server);
  fetch(`${second.base}/`).catch(() => {});
  await secondArrived;
  assert.equal((await sd.run()).forced, true);
  assert.deepEqual(forcedOrder, ['onClose']);
});

test('run() is idempotent', async (t) => {
  const { server } = await start(t, (req, res) => res.end('x'));
  let closes = 0;
  const shutdown = createShutdown(server, { onClose: async () => { closes++; } });
  const [a, b] = await Promise.all([shutdown.run(), shutdown.run()]);
  assert.equal(a, b);
  await shutdown.run();
  assert.equal(closes, 1);
});

test('onClose errors are reported, not thrown', async (t) => {
  const { server } = await start(t, (req, res) => res.end('x'));
  const result = await createShutdown(server, { onClose: async () => { throw new Error('db close failed'); } }).run();
  assert.equal(result.forced, false);
  assert.match(result.error.message, /db close failed/);
});
