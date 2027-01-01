import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { load } from '../../../../tools/load.mjs';
const { createProxy } = await load(import.meta.url);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const deferred = () => {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
};

// Polls a condition. The cap only matters when a test is about to fail.
async function waitFor(condition, what) {
  for (let i = 0; i < 1000; i++) {
    if (condition()) return;
    await sleep(5);
  }
  assert.fail(`timed out waiting for ${what}`);
}

// Waits until read() stops changing for 100 ms.
async function settle(read) {
  let last = -1;
  let same = 0;
  while (same < 5) {
    await sleep(20);
    const value = read();
    same = value === last ? same + 1 : 0;
    last = value;
  }
  return last;
}

// An upstream server that hands every connection to `handler`. Half-open so
// that it can keep writing after the proxy forwards a client's FIN.
async function upstream(t, handler) {
  const sockets = new Set();
  const server = net.createServer({ allowHalfOpen: true }, (socket) => {
    sockets.add(socket);
    socket.on('error', () => {});
    socket.on('close', () => sockets.delete(socket));
    handler(socket);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    for (const s of sockets) s.destroy();
    server.close();
  });
  return server.address().port;
}

async function startProxy(t, targetPort) {
  const proxy = createProxy({ target: { host: '127.0.0.1', port: targetPort } });
  t.after(() => proxy.close());
  const port = await proxy.listen();
  return { proxy, port };
}

function connect(t, port) {
  const socket = net.connect({ host: '127.0.0.1', port, allowHalfOpen: true });
  socket.on('error', () => {});
  t.after(() => socket.destroy());
  const received = [];
  const ended = deferred();
  const closed = deferred();
  socket.on('data', (d) => received.push(d));
  socket.on('end', ended.resolve);
  socket.on('close', closed.resolve);
  // `gone` settles when the proxy has hung up: it sent a FIN (end) or the socket closed.
  const gone = Promise.race([ended.promise, closed.promise]);
  return { socket, ended: ended.promise, closed: closed.promise, gone, text: () => Buffer.concat(received).toString() };
}

// Reads from a socket until FIN.
function collect(socket) {
  const received = [];
  const ended = deferred();
  socket.on('data', (d) => received.push(d));
  socket.on('end', () => ended.resolve(Buffer.concat(received).toString()));
  return ended.promise;
}

test('forwards bytes in both directions and counts each direction', async (t) => {
  const target = await upstream(t, (s) => {
    s.on('data', (d) => s.write(`pong:${d}`));
    s.on('end', () => s.end());
  });
  const { proxy, port } = await startProxy(t, target);
  const c = connect(t, port);
  c.socket.write('hello');
  await waitFor(() => c.text() === 'pong:hello', 'the reply');
  assert.deepEqual(proxy.stats(), { active: 1, total: 1, bytesUp: 5, bytesDown: 10 });
  c.socket.end();
  await c.closed;
  await waitFor(() => proxy.stats().active === 0, 'the connection to close');
  assert.deepEqual(proxy.stats(), { active: 0, total: 1, bytesUp: 5, bytesDown: 10 });
});

test('preserves arbitrary binary data and ordering', async (t) => {
  const target = await upstream(t, (s) => s.pipe(s));
  const { port } = await startProxy(t, target);
  const payload = Buffer.alloc(300_000);
  for (let i = 0; i < payload.length; i++) payload[i] = (i * 31 + (i >> 8)) & 0xff;
  const c = connect(t, port);
  const chunks = [];
  c.socket.on('data', (d) => chunks.push(d));
  c.socket.end(payload);
  await c.ended;
  assert.ok(Buffer.concat(chunks).equals(payload));
});

test('half-close from the client: upstream sees the FIN and can still reply', async (t) => {
  const target = await upstream(t, async (s) => {
    const body = await collect(s);
    s.end(`got:${body.length}`);
  });
  const { proxy, port } = await startProxy(t, target);
  const c = connect(t, port);
  c.socket.end('abc');
  await c.ended;
  assert.equal(c.text(), 'got:3');
  await c.closed;
  await waitFor(() => proxy.stats().active === 0, 'the connection to close');
});

test('half-close from the upstream: the client can still send', async (t) => {
  const seen = deferred();
  const target = await upstream(t, async (s) => {
    s.end('hi');
    seen.resolve(await collect(s));
  });
  const { port } = await startProxy(t, target);
  const c = connect(t, port);
  await c.ended;
  assert.equal(c.text(), 'hi');
  assert.equal(c.socket.destroyed, false, 'the client side must stay open after the upstream FIN');
  c.socket.write('late');
  c.socket.end(' data');
  assert.equal(await seen.promise, 'late data');
  await c.closed;
});

test('a reset from the upstream closes the client', async (t) => {
  const target = await upstream(t, (s) => s.resetAndDestroy());
  const { proxy, port } = await startProxy(t, target);
  const c = connect(t, port);
  await c.gone;
  await waitFor(() => proxy.stats().active === 0, 'the connection to be released');
});

test('a reset from the client closes the upstream connection', async (t) => {
  const upstreamClosed = deferred();
  const gotData = deferred();
  const target = await upstream(t, (s) => {
    s.on('data', gotData.resolve);
    // The proxy hangs up with a FIN or a reset, so either event counts.
    s.on('end', upstreamClosed.resolve);
    s.on('close', upstreamClosed.resolve);
  });
  const { proxy, port } = await startProxy(t, target);
  const c = connect(t, port);
  c.socket.write('x');
  await gotData.promise;
  c.socket.resetAndDestroy();
  await upstreamClosed.promise;
  await waitFor(() => proxy.stats().active === 0, 'the connection to be released');
});

test('an unreachable target closes the client and the proxy keeps serving', async (t) => {
  const probe = net.createServer();
  await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const deadPort = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  const { proxy, port } = await startProxy(t, deadPort);
  for (let i = 0; i < 2; i++) {
    const c = connect(t, port);
    await c.gone;
  }
  assert.equal(proxy.stats().active, 0);
  assert.equal(proxy.stats().total, 0);
});

test('concurrent connections are independent and stats add up', async (t) => {
  const target = await upstream(t, (s) => {
    s.on('data', (d) => s.write(d.toString().toUpperCase()));
    s.on('end', () => s.end());
  });
  const { proxy, port } = await startProxy(t, target);
  const clients = ['a', 'bb', 'ccc'].map((word) => ({ word, c: connect(t, port) }));
  for (const { word, c } of clients) c.socket.write(word);
  for (const { word, c } of clients) await waitFor(() => c.text() === word.toUpperCase(), `reply for ${word}`);
  assert.equal(proxy.stats().active, 3);
  for (const { c } of clients) c.socket.end();
  await Promise.all(clients.map(({ c }) => c.closed));
  await waitFor(() => proxy.stats().active === 0, 'all connections to close');
  assert.deepEqual(proxy.stats(), { active: 0, total: 3, bytesUp: 6, bytesDown: 6 });
});

const TOTAL = 128 * 1024 * 1024;
const CHUNK = Buffer.alloc(64 * 1024, 7);

test('backpressure: a client that does not read stalls the upstream sender', async (t) => {
  let sent = 0;
  const target = await upstream(t, (s) => {
    const pump = () => {
      while (sent < TOTAL) {
        sent += CHUNK.length;
        if (!s.write(CHUNK)) return void s.once('drain', pump);
      }
      s.end();
    };
    pump();
  });
  const { proxy, port } = await startProxy(t, target);
  const c = connect(t, port);
  c.socket.pause();
  c.socket.removeAllListeners('data');
  const stalled = await settle(() => sent);
  assert.ok(stalled < TOTAL / 2, `proxy buffered ${stalled} bytes instead of applying backpressure`);
  assert.ok(stalled > 0);

  let received = 0;
  c.socket.on('data', (d) => { received += d.length; });
  c.socket.resume();
  await c.ended;
  assert.equal(received, TOTAL);
  assert.equal(proxy.stats().bytesDown, TOTAL);
  assert.equal(proxy.stats().bytesUp, 0);
});

test('backpressure: an upstream that does not read stalls the uploading client', async (t) => {
  const done = deferred();
  let target;
  const holder = {};
  target = await upstream(t, (s) => {
    s.pause();
    holder.socket = s;
    holder.received = 0;
    s.on('data', (d) => { holder.received += d.length; });
    s.on('end', () => done.resolve());
  });
  const { proxy, port } = await startProxy(t, target);
  const c = connect(t, port);
  let sent = 0;
  const pump = () => {
    while (sent < TOTAL) {
      sent += CHUNK.length;
      if (!c.socket.write(CHUNK)) return void c.socket.once('drain', pump);
    }
    c.socket.end();
  };
  await waitFor(() => holder.socket, 'the upstream connection');
  pump();
  const stalled = await settle(() => sent);
  assert.ok(stalled < TOTAL / 2, `proxy buffered ${stalled} bytes instead of applying backpressure`);

  holder.socket.resume();
  await done.promise;
  assert.equal(holder.received, TOTAL);
  assert.equal(proxy.stats().bytesUp, TOTAL);
});

test('close() stops accepting, destroys open connections and releases everything', async (t) => {
  const upstreamClosed = deferred();
  const target = await upstream(t, (s) => {
    s.on('end', upstreamClosed.resolve);
    s.on('close', upstreamClosed.resolve);
    s.write('hello');
  });
  const { proxy, port } = await startProxy(t, target);
  const c = connect(t, port);
  await waitFor(() => c.text() === 'hello', 'the greeting');
  await proxy.close();
  await c.gone;
  await upstreamClosed.promise;
  assert.equal(proxy.stats().active, 0);
  const refused = deferred();
  const late = net.connect({ host: '127.0.0.1', port });
  late.on('error', (e) => refused.resolve(e.code));
  assert.equal(await refused.promise, 'ECONNREFUSED');
  await proxy.close();
});
