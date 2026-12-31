export function once(fn) {
  let called = false;
  let result;
  let failure;
  let failed = false;
  return function (...args) {
    if (!called) {
      called = true;
      try {
        result = fn.apply(this, args);
      } catch (err) {
        failed = true;
        failure = err;
      }
    }
    if (failed) throw failure;
    return result;
  };
}

export function memoize(fn, keyFn = (...args) => JSON.stringify(args)) {
  const cache = new Map();
  return function (...args) {
    const key = keyFn(...args);
    if (cache.has(key)) return cache.get(key);
    const value = fn.apply(this, args);
    cache.set(key, value);
    return value;
  };
}

export function memoizeAsync(fn, keyFn = (...args) => JSON.stringify(args)) {
  const inflight = new Map();
  return function (...args) {
    const key = keyFn(...args);
    if (inflight.has(key)) return inflight.get(key);
    const promise = Promise.resolve(fn.apply(this, args)).catch((err) => {
      inflight.delete(key);
      throw err;
    });
    inflight.set(key, promise);
    return promise;
  };
}

export function createIdGenerator(prefix) {
  let n = 0;
  return () => `${prefix}-${++n}`;
}
