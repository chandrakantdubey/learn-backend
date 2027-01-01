# Rate limiter service

## Requirements

- Limit requests per client (API key, user, IP) per rule, such as 100 per minute with bursts up to 20.
- Add negligible latency to every request.
- Work across many application instances.
- Decide what happens if the limiter itself fails.

## Algorithms

| Algorithm | Behavior | Notes |
|---|---|---|
| Fixed window | count per minute | simple, allows 2x burst at window edges |
| Sliding window log | store timestamps | exact, memory heavy |
| Sliding window counter | weight previous and current windows | good approximation, low memory |
| Token bucket | refill at a rate, spend per request, capacity allows bursts | the usual default |
| Leaky bucket | fixed drain rate | smooths traffic to a downstream |

See [lesson 05.05](../../tracks/node/05-api-design/05-rate-limiting) for a token bucket with an injected clock.

## Design

1. The gateway or middleware extracts the client key and the rule.
2. It calls the limiter: `allow(key, rule) -> { allowed, remaining, resetAt }`.
3. Rejected requests get `429` with `Retry-After` and `RateLimit-*` headers.

Shared state in Redis: one hash per key holding `tokens` and `updatedAt`, updated atomically with a Lua script (`EVALSHA`) so refill and spend are one step. Expire idle keys.

*Figure: middleware in every app instance asks a shared limiter for a decision. The token bucket lives in Redis and is updated atomically by one script per request.*

```mermaid
flowchart LR
    C["clients"] --> GW["gateway / middleware<br>extract key and rule"]
    GW --> RL["allow(key, rule)"]
    RL --> R[("Redis<br>tokens, updated_at per key<br>atomic Lua script")]
    RL -- "allowed" --> APP["application"]
    RL -- "denied" --> E429["429 + RateLimit-* headers"]
```

## Scaling

- Estimate: 50,000 req/s each doing one Redis call is fine for one node, and clusters shard by key.
- To cut latency and load, keep a **local** bucket per instance holding a share of the limit and reconcile with the shared store every few hundred milliseconds. Accept some overshoot.
- Partition keys by hash across Redis nodes. The same key must always reach the same node.

*Figure: local buckets absorb most requests and sync with the shared store every few hundred milliseconds. Overshoot is bounded by the number of instances times their local share.*

```mermaid
sequenceDiagram
    participant R as Request
    participant L as Local bucket (instance 1)
    participant S as Shared store
    R->>L: spend 1 token
    L-->>R: allowed (no network call)
    loop every 200 ms
        L->>S: report usage, fetch remaining global tokens
        S-->>L: new local share
    end
```

## Failure policy

- **Fail open** (allow when the limiter is down) protects availability. Right for general APIs.
- **Fail closed** protects a fragile or expensive backend. Right for login attempts and costly operations.
- Decide per rule, and alert on limiter errors.

*Figure: when the limiter itself is down, each rule decides: general APIs fail open and keep serving, expensive or security-sensitive routes fail closed.*

```mermaid
flowchart TD
    D["limiter unreachable"] --> RULE{"rule policy"}
    RULE -- "fail open<br>(general API)" --> ALLOW["allow, alert on limiter errors"]
    RULE -- "fail closed<br>(login, costly calls)" --> DENY["503 or 429, protect the backend"]
```

## Trade-offs

Exact global limits need a round trip per request. Local approximations are cheap but can exceed the limit by up to the number of instances times their local share. Choose by how costly an overshoot is.
