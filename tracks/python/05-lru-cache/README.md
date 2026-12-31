# LRU cache with TTL

A cache needs a bound on size (or it is a memory leak) and a bound on staleness (or it serves old data).

- **LRU** evicts the entry unused for the longest time. In Python, `collections.OrderedDict.move_to_end` makes this cheap.
- **TTL** expires entries by age. Check on read.

## Your task

`Cache(max_size, ttl, now)` with injected `now()` in seconds.

- `set(key, value, ttl=None)`: store, with an optional per-entry TTL override. Setting an existing key replaces it and refreshes its TTL and recency. When the cache is full, evict the least recently used **live** entry (drop expired ones first).
- `get(key, default=None)`: return the value, or `default` on a miss or an expired entry. A hit marks the key as most recently used but does **not** extend its TTL.
- `has(key)`: like `get` without changing recency.
- `delete(key)` returns whether a live entry was removed.
- `size`: a property counting live entries only.

An entry set at time `t` with TTL `n` is expired when `now() >= t + n`.

## Run

```bash
npm run py -- check 05
```

Background: [JavaScript version](../../../lessons/09-reliability/03-lru-cache-single-flight/README.md), [scalability and caching](../../../guides/scalability-and-caching.md).
