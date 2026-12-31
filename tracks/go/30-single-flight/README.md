# Single-flight

When a hot cache entry expires, a thousand requests can miss together and send a thousand identical queries to the database (a cache stampede). **Single-flight** makes concurrent calls for the same key share one execution: the first caller runs the function, the rest wait and receive its result. Go's `golang.org/x/sync/singleflight` does this; here you build it.

## Your task

`Group` (zero value ready to use) with `Do(key string, fn func() (any, error)) (any, error)`:

- If no call for `key` is in flight, run `fn` and return its result.
- If a call for `key` is already running, wait for it and return **the same value and error** without calling `fn`.
- Once a call finishes, the key is forgotten: the next `Do` for that key runs `fn` again (this is not a cache).
- Different keys run independently and in parallel: a slow key must not block a fast one.
- Safe for concurrent use. The tests run with `-race`. Use a `sync.Mutex` for the table of in-flight calls and a `sync.WaitGroup` or channel per call.

## Run

```bash
npm run go -- check 30
```

Background: [JavaScript version](../../../lessons/09-reliability/03-lru-cache-single-flight/README.md), [scalability and caching](../../../guides/scalability-and-caching.md).
