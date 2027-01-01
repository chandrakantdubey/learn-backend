# Closures: once, memoize, counters

A closure is a function that keeps access to the variables of the scope it was created in. In a server, closures hold per-instance state without globals: a rate limiter, a connection cache, a cached config.

## Concepts

- State lives in the enclosing scope and is private; only the returned functions can reach it.
- A `Map` keyed by a derived string is the simplest cache. Caching a promise (not its result) also deduplicates concurrent calls.
- Caching failures forever is a bug: a rejected promise must be evicted so the next call retries.

```js
function counter() {
  let n = 0;
  return () => ++n;
}
const next = counter();
next(); // 1
next(); // 2
```

## Your task

- `once(fn)` returns a function that calls `fn` the first time and returns that same result on every later call, ignoring arguments. If `fn` throws, the error is rethrown on every call and `fn` is not retried.
- `memoize(fn, keyFn = (...args) => JSON.stringify(args))` caches results by key.
- `memoizeAsync(fn, keyFn)` caches the in-flight promise so concurrent calls with the same key call `fn` once. If the promise rejects, evict the key so the next call retries.
- `createIdGenerator(prefix)` returns `next()` producing `prefix-1`, `prefix-2`, ... Separate generators are independent.

## Run

```bash
npm run check -- 01.04
```

## Going deeper

[Node.js runtime guide](../../../../guides/node-runtime-guide.md).
