export function createTokenBucket({ capacity, refillPerSec, now = Date.now }) {
  return {
    take(key, cost = 1) {
      throw new Error('TODO: implement take');
    },
    sweep() {
      throw new Error('TODO: implement sweep');
    },
    get size() {
      throw new Error('TODO: implement size');
    },
  };
}

export function rateLimitHeaders(result, limit) {
  throw new Error('TODO: implement rateLimitHeaders');
}
