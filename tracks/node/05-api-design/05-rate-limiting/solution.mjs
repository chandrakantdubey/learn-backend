export function createTokenBucket({ capacity, refillPerSec, now = Date.now }) {
  const buckets = new Map(); // key -> { tokens, updatedAt }

  function refill(bucket, t) {
    const elapsed = Math.max(0, t - bucket.updatedAt) / 1000;
    bucket.tokens = Math.min(capacity, bucket.tokens + elapsed * refillPerSec);
    bucket.updatedAt = t;
  }

  return {
    take(key, cost = 1) {
      if (cost > capacity) throw new RangeError(`cost ${cost} exceeds capacity ${capacity}`);
      const t = now();
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = { tokens: capacity, updatedAt: t };
        buckets.set(key, bucket);
      } else {
        refill(bucket, t);
      }
      if (bucket.tokens >= cost) {
        bucket.tokens -= cost;
        return { allowed: true, remaining: Math.floor(bucket.tokens), retryAfterMs: 0 };
      }
      return {
        allowed: false,
        remaining: Math.floor(bucket.tokens),
        retryAfterMs: Math.ceil(((cost - bucket.tokens) / refillPerSec) * 1000),
      };
    },
    sweep() {
      const t = now();
      let removed = 0;
      for (const [key, bucket] of buckets) {
        refill(bucket, t);
        if (bucket.tokens >= capacity) {
          buckets.delete(key);
          removed++;
        }
      }
      return removed;
    },
    get size() {
      return buckets.size;
    },
  };
}

export function rateLimitHeaders(result, limit) {
  const headers = { 'RateLimit-Limit': String(limit), 'RateLimit-Remaining': String(result.remaining) };
  if (!result.allowed) headers['Retry-After'] = String(Math.max(1, Math.ceil(result.retryAfterMs / 1000)));
  return headers;
}
