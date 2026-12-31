# LRU cache with TTL

A cache needs a bound on size (or it is a memory leak) and a bound on staleness (or it serves old data).

- **LRU** evicts the entry unused for the longest time. `container/list` plus a map gives O(1) operations.
- **TTL** expires entries by age. Check on read.

## Your task

`NewCache(max int, ttl time.Duration, now func() time.Time) *Cache`, with an injected clock. Not required to be thread-safe here; add a `sync.Mutex` as a stretch goal.

- `Set(key string, value any)` and `SetTTL(key string, value any, ttl time.Duration)`. Setting an existing key replaces it and refreshes its TTL and recency. When full, drop expired entries first, then evict the least recently used one.
- `Get(key string) (any, bool)`: a hit marks the key most recently used but does **not** extend its TTL.
- `Has(key string) bool`: like `Get` without changing recency.
- `Delete(key string) bool` returns whether a live entry was removed.
- `Size() int` counts live entries only.

An entry set at time `t` with TTL `d` is expired when `now >= t + d`.

## Run

```bash
npm run go -- check 05
```

Background: [caching in JavaScript](../../../lessons/09-reliability/03-lru-cache-single-flight/README.md), [scalability and caching](../../../guides/scalability-and-caching.md).
