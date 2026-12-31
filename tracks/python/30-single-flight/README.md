# Single-flight

When a hot cache entry expires, a thousand requests can miss together and send a thousand identical queries to the database (a cache stampede). **Single-flight** makes concurrent calls for the same key share one execution: the first caller runs the function, the rest wait and receive its result.

## Your task

`SingleFlight` with `do(key, fn)`:

- If no call for `key` is in flight, run `fn()` and return its result.
- If a call for `key` is already running, wait for it and return **the same result** without calling `fn`.
- If the running call raises, every waiter raises the same exception.
- Once a call finishes, the key is forgotten: the next `do` for that key runs `fn` again (this is not a cache).
- Different keys run independently and in parallel.
- Must be thread-safe. Use a lock around the table of in-flight calls and an `Event` per call.

## Run

```bash
npm run py -- check 30
```

Background: [JavaScript version](../../../lessons/09-reliability/03-lru-cache-single-flight/README.md), [scalability and caching](../../../guides/scalability-and-caching.md).
