# LRU cache with TTL and single-flight loading

A cache trades freshness for speed and load. Two things make it safe: a bound on size (or it is a memory leak) and a bound on staleness (or it serves yesterday's price).

<!-- diagram:09-reliability/03-lru-cache-single-flight -->
*Figure: when a hot key expires, many requests miss at once. Single-flight lets the first one load the value while the rest wait for the same result, so the database sees one query instead of a stampede.*

```mermaid
sequenceDiagram
    participant R1 as Request 1
    participant R2 as Request 2..N
    participant C as Cache + single-flight
    participant DB as Database
    R1->>C: get(product:7)
    C->>C: miss, no load in flight: start one
    C->>DB: SELECT ... WHERE id = 7
    R2->>C: get(product:7)
    C->>C: miss, load in flight: wait
    DB-->>C: row
    C->>C: store with TTL, evict least recently used if full
    C-->>R1: value
    C-->>R2: same value (no extra query)
```
<!-- /diagram:09-reliability/03-lru-cache-single-flight -->

## Concepts

- **LRU** (least recently used) evicts the entry unused the longest when the cache is full. A `Map` iterates in insertion order, so "delete then re-set" moves a key to the most-recent end and the first key is the eviction candidate.
- **TTL** expires entries by age. Check expiry on read; a background sweep is optional.
- **Cache stampede**: when a hot key expires, 1,000 concurrent requests all miss and all hit the database. **Single-flight** shares one in-flight load per key: the first miss starts the loader, the rest await the same promise.
- Never cache a failure as if it were a value. Remove the in-flight entry when the loader rejects so the next call retries.
- Cache `null` ("not found") results deliberately, with a short TTL, or attackers can force database hits by requesting ids that do not exist (negative caching).
- Invalidate on write. "There are only two hard things in computer science" applies here: prefer short TTLs over complex invalidation unless you need exactness.

## Your task

`createCache({ max, ttlMs, now = Date.now })`:

- `set(key, value, ttlOverrideMs)`, `get(key)` (returns `undefined` on miss or expiry; a hit refreshes recency but **not** the TTL), `has(key)` (no recency change), `delete(key)`, `size` (live entries; expired entries are purged first), `clear()`.
- When setting a new key would exceed `max`, evict the least recently used live entry.
- `getOrLoad(key, loader, ttlOverrideMs)`: returns a cached value (including `null`), otherwise calls `loader()` once per key even under concurrency, caches the result, and returns it. If `loader` throws, nothing is cached and every waiter rejects. A load that finishes after `delete(key)` or `clear()` was called during the load must not store its (now stale) value.

## Run

```bash
npm run check -- 09.03
```

## Going deeper

[Async work and messaging](../../../../guides/async-work-and-messaging.md), [Testing, observability and operations](../../../../guides/testing-observability-operations.md).
