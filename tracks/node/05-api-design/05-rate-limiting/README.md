# Rate limiting with a token bucket

Rate limits protect your service from abusive clients, buggy retry loops and expensive endpoints. They answer `429 Too Many Requests` with `Retry-After`, so well-behaved clients can slow down.

<!-- diagram:05-api-design/05-rate-limiting -->
*Figure: a token bucket refills continuously up to its capacity. Each request spends tokens, a full bucket allows a burst, and an empty bucket rejects with 429 and a `Retry-After`.*

```mermaid
flowchart LR
    R["Refill: rate tokens per second<br>up to capacity"] --> B[("Bucket<br>tokens = min(capacity, tokens + elapsed x rate)")]
    Q["Request costing n tokens"] --> D{"tokens >= n?"}
    B --> D
    D -- "yes" --> OK["Allow<br>tokens -= n"]
    D -- "no" --> NO["429 Too Many Requests<br>Retry-After = (n - tokens) / rate"]
```
<!-- /diagram:05-api-design/05-rate-limiting -->

## Algorithms

| Algorithm | Behavior | Weakness |
|---|---|---|
| Fixed window | N requests per calendar window | A client can send 2N around a window boundary |
| Sliding log | Exact count over the last window | Stores a timestamp per request |
| **Token bucket** | Bucket holds up to `capacity` tokens, refills at `rate`/s, each request takes one | Allows bursts up to `capacity` by design |

Token bucket needs no timer: when a request arrives compute `tokens = min(capacity, tokens + elapsed * rate)`, then try to take.

## Concepts

- Limits are per key: API key, user id or IP. Behind a proxy the IP is in `X-Forwarded-For`, which a client can forge unless your proxy overwrites it.
- State in a `Map` is per process. With several instances use a shared store (Redis) or accept `limit * instances`.
- Idle buckets must be evicted or the map grows with every key ever seen.
- Inject the clock so tests do not sleep.

## Your task

`createTokenBucket({ capacity, refillPerSec, now = Date.now })`:

- `take(key, cost = 1)` returns `{ allowed, remaining, retryAfterMs }`. A new key starts full. `remaining` is `Math.floor(tokens)` after the call. When denied, no tokens are consumed, and `retryAfterMs = Math.ceil((cost - tokens) / refillPerSec * 1000)`; when allowed it is `0`. A `cost` above `capacity` can never succeed: throw `RangeError`.
- `sweep()` removes buckets that have refilled completely (equivalent to a new key) and returns how many it removed.
- `size` getter: number of tracked keys.

`rateLimitHeaders(result, limit)` returns `{ 'RateLimit-Limit': String(limit), 'RateLimit-Remaining': String(remaining) }` and, when denied, `'Retry-After'` as whole seconds (`Math.ceil(retryAfterMs / 1000)`, at least 1).

## Run

```bash
npm run check -- 05.05
```

## Going deeper

[HTTP and API contracts](../../../../guides/http-and-api-contracts.md).
