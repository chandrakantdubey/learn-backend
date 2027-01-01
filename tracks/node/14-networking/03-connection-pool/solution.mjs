export class PoolTimeoutError extends Error {
  constructor() {
    super('Timed out waiting for a connection');
    this.name = 'PoolTimeoutError';
    this.code = 'POOL_TIMEOUT';
  }
}

export class PoolClosedError extends Error {
  constructor() {
    super('Pool is closed');
    this.name = 'PoolClosedError';
    this.code = 'POOL_CLOSED';
  }
}

const realTimer = (fn, ms) => {
  const handle = setTimeout(fn, ms);
  return () => clearTimeout(handle);
};

export function createPool({
  create,
  destroy = () => {},
  validate = null,
  max = 10,
  acquireTimeoutMs = 1000,
  idleTimeoutMs = 30_000,
  now = Date.now,
  setTimer = realTimer,
} = {}) {
  const idle = []; // { conn, since }, oldest first
  const waiters = []; // callers still in line, oldest first
  const live = new Set(); // every caller whose acquire() has not settled yet
  const out = new Set(); // connections handed to callers
  const drained = []; // resolvers waiting for size === 0
  let size = 0; // idle + checked out + being created, validated or destroyed
  let closed = false;

  // Closes a connection and frees its slot only after destroy() has finished.
  async function retire(conn) {
    try {
      await destroy(conn);
    } catch {
      // A failing destroy must not leak the slot.
    }
    size--;
    pump();
    if (size === 0) for (const done of drained.splice(0)) done();
  }

  // Settles a waiter exactly once. Returns false if it already settled.
  function settle(waiter, fn) {
    if (waiter.settled) return false;
    waiter.settled = true;
    live.delete(waiter);
    waiter.cancel();
    fn();
    return true;
  }

  function deliver(conn, waiter) {
    return settle(waiter, () => {
      out.add(conn);
      waiter.resolve(conn);
    });
  }

  // A connection nobody asked for: give it to the next waiter or park it.
  function putBack(conn) {
    if (closed) return void retire(conn);
    const waiter = waiters.shift();
    if (waiter) deliver(conn, waiter);
    else idle.push({ conn, since: now() });
  }

  async function healthy(entry) {
    if (now() - entry.since >= idleTimeoutMs) return false;
    if (!validate) return true;
    try {
      return Boolean(await validate(entry.conn));
    } catch {
      return false;
    }
  }

  async function serveIdle(entry, waiter) {
    if (!(await healthy(entry))) {
      await retire(entry.conn);
      if (!waiter.settled) {
        waiters.unshift(waiter);
        pump();
      }
      return;
    }
    if (!deliver(entry.conn, waiter)) putBack(entry.conn);
  }

  async function serveNew(waiter) {
    let conn;
    try {
      conn = await create();
    } catch (err) {
      size--;
      settle(waiter, () => waiter.reject(err));
      pump();
      return;
    }
    if (!deliver(conn, waiter)) putBack(conn);
  }

  function pump() {
    while (waiters.length > 0) {
      if (idle.length > 0) {
        void serveIdle(idle.pop(), waiters.shift()); // newest first
      } else if (size < max) {
        size++;
        void serveNew(waiters.shift());
      } else {
        break;
      }
    }
  }

  return {
    acquire() {
      if (closed) return Promise.reject(new PoolClosedError());
      return new Promise((resolve, reject) => {
        const waiter = { resolve, reject, settled: false, cancel: () => {} };
        waiter.cancel = setTimer(() => {
          settle(waiter, () => {
            const i = waiters.indexOf(waiter);
            if (i >= 0) waiters.splice(i, 1);
            reject(new PoolTimeoutError());
          });
        }, acquireTimeoutMs);
        live.add(waiter);
        waiters.push(waiter);
        pump();
      });
    },

    release(conn, err) {
      if (!out.delete(conn)) throw new Error('Connection is not checked out');
      if (err || closed) void retire(conn);
      else putBack(conn);
    },

    async evictIdle() {
      const stale = idle.filter((e) => now() - e.since >= idleTimeoutMs);
      for (const entry of stale) idle.splice(idle.indexOf(entry), 1);
      await Promise.all(stale.map((e) => retire(e.conn)));
      return stale.length;
    },

    async close() {
      closed = true;
      waiters.length = 0;
      for (const waiter of [...live]) settle(waiter, () => waiter.reject(new PoolClosedError()));
      for (const entry of idle.splice(0)) void retire(entry.conn);
      if (size > 0) await new Promise((resolve) => drained.push(resolve));
    },

    get stats() {
      return { size, idle: idle.length, inUse: out.size, waiting: waiters.length };
    },
  };
}
