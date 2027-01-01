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
  return {
    async acquire() {
      throw new Error('TODO: implement acquire');
    },
    release(conn, err) {
      throw new Error('TODO: implement release');
    },
    async evictIdle() {
      throw new Error('TODO: implement evictIdle');
    },
    async close() {
      throw new Error('TODO: implement close');
    },
    get stats() {
      throw new Error('TODO: implement stats');
    },
  };
}
