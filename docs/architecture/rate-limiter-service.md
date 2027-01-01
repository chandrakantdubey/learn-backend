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

## Scaling

- Estimate: 50,000 req/s each doing one Redis call is fine for one node, and clusters shard by key.
- To cut latency and load, keep a **local** bucket per instance holding a share of the limit and reconcile with the shared store every few hundred milliseconds. Accept some overshoot.
- Partition keys by hash across Redis nodes. The same key must always reach the same node.

## Failure policy

- **Fail open** (allow when the limiter is down) protects availability. Right for general APIs.
- **Fail closed** protects a fragile or expensive backend. Right for login attempts and costly operations.
- Decide per rule, and alert on limiter errors.

## Trade-offs

Exact global limits need a round trip per request. Local approximations are cheap but can exceed the limit by up to the number of instances times their local share. Choose by how costly an overshoot is.
