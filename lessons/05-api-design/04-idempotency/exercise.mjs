export function requestFingerprint({ method, path, body }) {
  throw new Error('TODO: implement requestFingerprint');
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
  return {
    async run(key, fingerprint, fn) {
      throw new Error('TODO: implement run');
    },
    get size() {
      throw new Error('TODO: implement size');
    },
  };
}
