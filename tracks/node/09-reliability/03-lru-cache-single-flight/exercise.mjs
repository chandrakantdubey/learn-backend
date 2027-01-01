export function createCache({ max, ttlMs, now = Date.now }) {
  return {
    set(key, value, ttlOverrideMs) { throw new Error('TODO: set'); },
    get(key) { throw new Error('TODO: get'); },
    has(key) { throw new Error('TODO: has'); },
    delete(key) { throw new Error('TODO: delete'); },
    clear() { throw new Error('TODO: clear'); },
    getOrLoad(key, loader, ttlOverrideMs) { throw new Error('TODO: getOrLoad'); },
    get size() { throw new Error('TODO: size'); },
  };
}
