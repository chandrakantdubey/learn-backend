# LRU cache with TTL and single-flight loading

A cache trades freshness for speed. This lesson has two parts that are usually deployed together: a bounded cache with expiry, and single-flight loading so that a cache miss on a hot key does not send a thousand identical queries to the database.

A cache needs a bound on size (or it is a memory leak) and a bound on staleness (or it serves old data).

- **LRU** evicts the entry unused for the longest time. In Python, `collections.OrderedDict.move_to_end` makes this cheap.
- **TTL** expires entries by age. Check on read.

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

## Part 1: LRU cache with TTL

`Cache(max_size, ttl, now)` with injected `now()` in seconds.

- `set(key, value, ttl=None)`: store, with an optional per-entry TTL override. Setting an existing key replaces it and refreshes its TTL and recency. When the cache is full, evict the least recently used **live** entry (drop expired ones first).
- `get(key, default=None)`: return the value, or `default` on a miss or an expired entry. A hit marks the key as most recently used but does **not** extend its TTL.
- `has(key)`: like `get` without changing recency.
- `delete(key)` returns whether a live entry was removed.
- `size`: a property counting live entries only.

An entry set at time `t` with TTL `n` is expired when `now() >= t + n`.

## Part 2: single-flight

When a hot cache entry expires, a thousand requests can miss together and send a thousand identical queries to the database (a cache stampede). **Single-flight** makes concurrent calls for the same key share one execution: the first caller runs the function, the rest wait and receive its result.

`SingleFlight` with `do(key, fn)`:

- If no call for `key` is in flight, run `fn()` and return its result.
- If a call for `key` is already running, wait for it and return **the same result** without calling `fn`.
- If the running call raises, every waiter raises the same exception.
- Once a call finishes, the key is forgotten: the next `do` for that key runs `fn` again (this is not a cache).
- Different keys run independently and in parallel.
- Must be thread-safe. Use a lock around the table of in-flight calls and an `Event` per call.

## Run

```bash
npm run py -- check 09.03
```

Background: [JavaScript version](../../../node/09-reliability/03-lru-cache-single-flight/README.md), [scalability and caching](../../../../guides/scalability-and-caching.md).
