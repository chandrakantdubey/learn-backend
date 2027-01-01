import { createHash } from 'node:crypto';

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((k) => [k, canonical(value[k])]));
  }
  return value;
}

export function requestFingerprint({ method, path, body }) {
  return createHash('sha256')
    .update(JSON.stringify([method.toUpperCase(), path, canonical(body ?? null)]))
    .digest('hex');
}

export class IdempotencyConflictError extends Error {
  constructor(key) {
    super(`Idempotency key ${key} was already used with a different request`);
    this.name = 'IdempotencyConflictError';
    this.status = 422;
    this.code = 'idempotency_key_reuse';
  }
}

export function createIdempotencyStore({ ttlMs = 86_400_000, now = Date.now } = {}) {
  const entries = new Map(); // key -> { fingerprint, promise, completedAt? }

  function live(key) {
    const entry = entries.get(key);
    if (entry && entry.completedAt !== undefined && now() - entry.completedAt >= ttlMs) {
      entries.delete(key);
      return undefined;
    }
    return entry;
  }

  return {
    async run(key, fingerprint, fn) {
      const existing = live(key);
      if (existing) {
        if (existing.fingerprint !== fingerprint) throw new IdempotencyConflictError(key);
        const value = await existing.promise;
        return { replayed: true, value };
      }
      const entry = { fingerprint, promise: undefined, completedAt: undefined };
      entry.promise = (async () => fn())();
      entries.set(key, entry);
      try {
        const value = await entry.promise;
        entry.completedAt = now();
        return { replayed: false, value };
      } catch (err) {
        if (entries.get(key) === entry) entries.delete(key);
        throw err;
      }
    },
    get size() {
      for (const key of [...entries.keys()]) live(key);
      return entries.size;
    },
  };
}
