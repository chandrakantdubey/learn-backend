import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { load } from '../../../../tools/load.mjs';
const { createPool, PoolTimeoutError, PoolClosedError } = await load(import.meta.url);

const tick = () => new Promise((resolve) => setImmediate(resolve));

// Tracks a promise without awaiting it, so tests can ask "is it settled yet?".
function track(promise) {
  const state = { settled: false, value: undefined, error: undefined };
  promise.then(
    (v) => { state.settled = true; state.value = v; },
    (e) => { state.settled = true; state.error = e; },
  );
  return state;
}

function setup(options = {}) {
  let t = 0;
  const log = { created: [], destroyed: [], validated: [] };
  const timers = [];
  const pool = createPool({
    create: async () => {
      const conn = { id: log.created.length + 1 };
      log.created.push(conn);
      return conn;
    },
    destroy: async (conn) => { log.destroyed.push(conn); },
    max: 2,
    acquireTimeoutMs: 500,
    idleTimeoutMs: 1000,
    now: () => t,
    setTimer: (fn, ms) => {
      const timer = { fn, ms, cancelled: false };
      timers.push(timer);
      return () => { timer.cancelled = true; };
    },
    ...options,
  });
  const fire = () => { for (const timer of timers) if (!timer.cancelled) timer.fn(); };
  return { pool, log, timers, fire, advance: (ms) => { t += ms; } };
}

test('creates connections lazily and reuses a released one', async () => {
  const { pool, log } = setup();
  assert.equal(log.created.length, 0);
  const a = await pool.acquire();
  pool.release(a);
  const b = await pool.acquire();
  assert.equal(b, a);
  assert.equal(log.created.length, 1);
});

test('hands out the most recently released idle connection first', async () => {
  const { pool } = setup();
  const a = await pool.acquire();
  const b = await pool.acquire();
  pool.release(a);
  pool.release(b);
  assert.equal(await pool.acquire(), b);
  assert.equal(await pool.acquire(), a);
});

test('never creates more than max connections and queues the rest', async () => {
  const { pool, log } = setup();
  await pool.acquire();
  await pool.acquire();
  const third = track(pool.acquire());
  await tick();
  assert.equal(third.settled, false);
  assert.equal(log.created.length, 2);
  assert.deepEqual(pool.stats, { size: 2, idle: 0, inUse: 2, waiting: 1 });
});

test('a released connection goes straight to the oldest waiter', async () => {
  const { pool, log } = setup({ max: 1 });
  const a = await pool.acquire();
  const first = track(pool.acquire());
  const second = track(pool.acquire());
  await tick();
  pool.release(a);
  await tick();
  assert.equal(first.value, a);
  assert.equal(second.settled, false);
  pool.release(a);
  await tick();
  assert.equal(second.value, a);
  assert.equal(log.created.length, 1);
});

test('acquire times out with PoolTimeoutError and leaves the queue', async () => {
  const { pool, timers, fire } = setup({ max: 1 });
  const a = await pool.acquire();
  const waiting = track(pool.acquire());
  await tick();
  assert.equal(timers.at(-1).ms, 500);
  fire();
  await tick();
  assert.ok(waiting.error instanceof PoolTimeoutError);
  assert.equal(waiting.error.code, 'POOL_TIMEOUT');
  assert.equal(pool.stats.waiting, 0);
  pool.release(a);
  assert.deepEqual(pool.stats, { size: 1, idle: 1, inUse: 0, waiting: 0 }, 'the timed-out caller must not receive the connection');
});

test('a served waiter cancels its timeout timer', async () => {
  const { pool, timers } = setup({ max: 1 });
  const a = await pool.acquire();
  const waiting = track(pool.acquire());
  await tick();
  pool.release(a);
  await tick();
  assert.equal(waiting.value, a);
  assert.ok(timers.every((timer) => timer.cancelled), 'every timer must be cancelled once its waiter settled');
});

test('an idle connection older than idleTimeoutMs is destroyed and replaced', async () => {
  const { pool, log, advance } = setup();
  const a = await pool.acquire();
  pool.release(a);
  advance(1000);
  const b = await pool.acquire();
  assert.notEqual(b, a);
  assert.deepEqual(log.destroyed, [a]);
  assert.equal(log.created.length, 2);
});

test('an idle connection just under idleTimeoutMs is reused', async () => {
  const { pool, log, advance } = setup();
  const a = await pool.acquire();
  pool.release(a);
  advance(999);
  assert.equal(await pool.acquire(), a);
  assert.deepEqual(log.destroyed, []);
});

test('idle age is measured from the release, not from creation', async () => {
  const { pool, advance } = setup();
  const a = await pool.acquire();
  advance(5000);
  pool.release(a);
  advance(500);
  assert.equal(await pool.acquire(), a);
});

test('evictIdle destroys only stale idle connections and returns how many', async () => {
  const { pool, log, advance } = setup({ max: 3 });
  const a = await pool.acquire();
  const b = await pool.acquire();
  const c = await pool.acquire();
  pool.release(a);
  advance(600);
  pool.release(b);
  advance(500); // a idle 1100, b idle 500, c still checked out
  assert.equal(await pool.evictIdle(), 1);
  assert.deepEqual(log.destroyed, [a]);
  assert.deepEqual(pool.stats, { size: 2, idle: 1, inUse: 1, waiting: 0 });
  assert.equal(await pool.evictIdle(), 0);
  pool.release(c);
});

test('release with an error destroys the connection and frees its slot', async () => {
  const { pool, log } = setup({ max: 1 });
  const a = await pool.acquire();
  const waiting = track(pool.acquire());
  await tick();
  pool.release(a, new Error('ECONNRESET'));
  await tick();
  assert.deepEqual(log.destroyed, [a]);
  assert.equal(log.created.length, 2);
  assert.notEqual(waiting.value, a);
  assert.deepEqual(pool.stats, { size: 1, idle: 0, inUse: 1, waiting: 0 });
});

test('a broken connection is never handed out again', async () => {
  const { pool } = setup();
  const a = await pool.acquire();
  pool.release(a, new Error('broken'));
  const b = await pool.acquire();
  assert.notEqual(b, a);
});

test('the slot is freed only after destroy() has finished', async () => {
  let finish;
  const { pool, log } = setup({
    max: 1,
    destroy: () => new Promise((resolve) => { finish = resolve; }),
  });
  const a = await pool.acquire();
  const waiting = track(pool.acquire());
  await tick();
  pool.release(a, new Error('broken'));
  await tick();
  assert.equal(log.created.length, 1, 'no replacement while the old connection is still closing');
  assert.equal(waiting.settled, false);
  finish();
  await tick();
  assert.equal(log.created.length, 2);
  assert.equal(waiting.value.id, 2);
});

test('validate runs when borrowing an idle connection; unhealthy ones are destroyed', async () => {
  const bad = new Set();
  const { pool, log } = setup({ validate: async (conn) => !bad.has(conn) });
  const a = await pool.acquire();
  pool.release(a);
  bad.add(a);
  const b = await pool.acquire();
  assert.notEqual(b, a);
  assert.deepEqual(log.destroyed, [a]);
});

test('validate skips unhealthy idle connections until a healthy one is found', async () => {
  const bad = new Set();
  const { pool, log } = setup({ max: 3, validate: (conn) => !bad.has(conn) });
  const a = await pool.acquire();
  const b = await pool.acquire();
  const c = await pool.acquire();
  pool.release(a);
  pool.release(b);
  pool.release(c);
  bad.add(c);
  bad.add(b);
  assert.equal(await pool.acquire(), a);
  assert.deepEqual(log.destroyed.sort((x, y) => x.id - y.id), [b, c]);
  assert.equal(log.created.length, 3);
});

test('a validate that throws counts as unhealthy', async () => {
  const { pool, log } = setup({ validate: () => { throw new Error('probe failed'); } });
  const a = await pool.acquire();
  pool.release(a);
  const b = await pool.acquire();
  assert.notEqual(b, a);
  assert.deepEqual(log.destroyed, [a]);
});

test('validate is not called for new connections or direct hand-offs', async () => {
  let calls = 0;
  const { pool } = setup({ max: 1, validate: () => { calls++; return true; } });
  const a = await pool.acquire();
  const waiting = track(pool.acquire());
  await tick();
  pool.release(a);
  await tick();
  assert.equal(waiting.value, a);
  assert.equal(calls, 0);
});

test('a failing create rejects that acquire and frees the slot', async () => {
  let fail = true;
  const { pool } = setup({
    max: 1,
    create: async () => {
      if (fail) throw new Error('connect refused');
      return { id: 'ok' };
    },
  });
  await assert.rejects(pool.acquire(), /connect refused/);
  assert.deepEqual(pool.stats, { size: 0, idle: 0, inUse: 0, waiting: 0 });
  fail = false;
  assert.equal((await pool.acquire()).id, 'ok');
});

test('release of a connection that is not checked out throws', async () => {
  const { pool } = setup();
  const a = await pool.acquire();
  pool.release(a);
  assert.throws(() => pool.release(a), /not checked out/);
  assert.throws(() => pool.release({ id: 'stranger' }), /not checked out/);
  assert.equal(pool.stats.idle, 1, 'a rejected release must not change the pool');
});

test('close rejects waiters, destroys idle connections and refuses new acquires', async () => {
  const { pool, log } = setup({ max: 2 });
  const a = await pool.acquire();
  const b = await pool.acquire();
  pool.release(a);
  const c = await pool.acquire(); // a again
  const waiting = track(pool.acquire());
  await tick();
  pool.release(c);
  await tick(); // waiter took it
  assert.equal(waiting.value, a);
  const second = track(pool.acquire());
  const third = track(pool.acquire());
  await tick();
  const closing = track(pool.close());
  await tick();
  assert.ok(second.error instanceof PoolClosedError);
  assert.ok(third.error instanceof PoolClosedError);
  assert.equal(closing.settled, false, 'close waits for checked-out connections');
  pool.release(a);
  await tick();
  assert.equal(closing.settled, false);
  pool.release(b);
  await tick();
  assert.equal(closing.settled, true);
  assert.equal(log.destroyed.length, 2);
  await assert.rejects(pool.acquire(), (e) => e instanceof PoolClosedError && e.code === 'POOL_CLOSED');
  assert.deepEqual(pool.stats, { size: 0, idle: 0, inUse: 0, waiting: 0 });
});

test('close destroys idle connections and can be called twice', async () => {
  const { pool, log } = setup();
  const a = await pool.acquire();
  const b = await pool.acquire();
  pool.release(a);
  pool.release(b);
  await pool.close();
  assert.equal(log.destroyed.length, 2);
  await pool.close();
  assert.equal(log.destroyed.length, 2);
});

test('close finishes even when destroy throws', async () => {
  const { pool } = setup({ destroy: async () => { throw new Error('already closed'); } });
  pool.release(await pool.acquire());
  await pool.close();
  assert.equal(pool.stats.size, 0);
});

test('close waits for a connection that is still being created', async () => {
  let finish;
  const destroyed = [];
  const { pool } = setup({
    create: () => new Promise((resolve) => { finish = () => resolve({ id: 'late' }); }),
    destroy: (conn) => { destroyed.push(conn); },
  });
  const acquiring = track(pool.acquire());
  await tick();
  const closing = track(pool.close());
  await tick();
  assert.ok(acquiring.error instanceof PoolClosedError);
  assert.equal(closing.settled, false);
  finish();
  await tick();
  assert.equal(closing.settled, true);
  assert.deepEqual(destroyed, [{ id: 'late' }]);
});

// Real sockets: the pool is generic, so the same code pools TCP connections.
test('pools real TCP connections and drops one the server closed', async () => {
  const serverSockets = [];
  const server = net.createServer((socket) => {
    serverSockets.push(socket);
    socket.on('data', (chunk) => socket.write(chunk));
    socket.on('error', () => {});
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  let pool;
  after(async () => {
    await pool?.close().catch(() => {});
    for (const socket of serverSockets) socket.destroy();
    await new Promise((resolve) => server.close(resolve));
  });

  const connect = () => new Promise((resolve, reject) => {
    const socket = net.connect(port, '127.0.0.1');
    socket.once('connect', () => resolve(socket));
    socket.once('error', reject);
  });
  const roundTrip = (socket, text) => new Promise((resolve) => {
    socket.once('data', (chunk) => resolve(chunk.toString()));
    socket.write(text);
  });

  pool = createPool({
    create: connect,
    destroy: (socket) => { socket.destroy(); },
    validate: (socket) => !socket.destroyed && socket.readable && socket.writable,
    max: 2,
  });

  const first = await pool.acquire();
  assert.equal(await roundTrip(first, 'ping'), 'ping');
  pool.release(first);
  const again = await pool.acquire();
  assert.equal(again, first, 'the idle socket is reused');
  assert.equal(await roundTrip(again, 'pong'), 'pong');
  assert.equal(serverSockets.length, 1);
  pool.release(again);

  const closed = new Promise((resolve) => first.once('close', resolve));
  serverSockets[0].destroy();
  await closed;

  const replacement = await pool.acquire();
  assert.notEqual(replacement, first);
  assert.equal(await roundTrip(replacement, 'hello'), 'hello');
  assert.equal(serverSockets.length, 2);
  pool.release(replacement);
  await pool.close();
  assert.equal(replacement.destroyed, true);
});
