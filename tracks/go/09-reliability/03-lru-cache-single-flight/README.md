# LRU cache with TTL and single-flight loading

A cache trades freshness for speed. This lesson has two parts that are usually deployed together: a bounded cache with expiry, and single-flight loading so that a cache miss on a hot key does not send a thousand identical queries to the database.

A cache needs a bound on size (or it is a memory leak) and a bound on staleness (or it serves old data).

- **LRU** evicts the entry unused for the longest time. `container/list` plus a map gives O(1) operations.
- **TTL** expires entries by age. Check on read.

## Part 1: LRU cache with TTL

`NewCache(max int, ttl time.Duration, now func() time.Time) *Cache`, with an injected clock. Not required to be thread-safe here; add a `sync.Mutex` as a stretch goal.

- `Set(key string, value any)` and `SetTTL(key string, value any, ttl time.Duration)`. Setting an existing key replaces it and refreshes its TTL and recency. When full, drop expired entries first, then evict the least recently used one.
- `Get(key string) (any, bool)`: a hit marks the key most recently used but does **not** extend its TTL.
- `Has(key string) bool`: like `Get` without changing recency.
- `Delete(key string) bool` returns whether a live entry was removed.
- `Size() int` counts live entries only.

An entry set at time `t` with TTL `d` is expired when `now >= t + d`.

## Part 2: single-flight

When a hot cache entry expires, a thousand requests can miss together and send a thousand identical queries to the database (a cache stampede). **Single-flight** makes concurrent calls for the same key share one execution: the first caller runs the function, the rest wait and receive its result. Go's `golang.org/x/sync/singleflight` does this; here you build it.

`Group` (zero value ready to use) with `Do(key string, fn func() (any, error)) (any, error)`:

- If no call for `key` is in flight, run `fn` and return its result.
- If a call for `key` is already running, wait for it and return **the same value and error** without calling `fn`.
- Once a call finishes, the key is forgotten: the next `Do` for that key runs `fn` again (this is not a cache).
- Different keys run independently and in parallel: a slow key must not block a fast one.
- Safe for concurrent use. The tests run with `-race`. Use a `sync.Mutex` for the table of in-flight calls and a `sync.WaitGroup` or channel per call.

## Run

```bash
npm run go -- check 09.03
```

Background: [caching in JavaScript](../../../node/09-reliability/03-lru-cache-single-flight/README.md), [scalability and caching](../../../../guides/scalability-and-caching.md).
