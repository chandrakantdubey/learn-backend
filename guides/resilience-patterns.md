# Resilience patterns

Practice: lessons [09](../curriculum/09-reliability.md). Further reading: [Reliability and resilience resources](../docs/learning-resources/reliability-and-resilience.md).

## Principles

- Assume every dependency will be slow or down. Decide ahead what your service does then.
- Bound everything: timeouts, queue sizes, concurrency, retries, memory.
- Fail fast and visibly rather than hang.

## Patterns

| Pattern | Use it for | Notes |
|---|---|---|
| Timeout | every network call | set from the caller's own deadline, not a guess; propagate remaining time downstream |
| Retry with backoff and jitter | transient failures | only for idempotent operations; cap attempts and total time; retry at one layer only |
| Circuit breaker ([09.02](../tracks/node/09-reliability/02-circuit-breaker)) | failing dependency | stop calling for a cool-down, probe with a few requests (half-open) |
| Bulkhead | isolating workloads | separate pools so one slow dependency cannot use all threads or connections |
| Rate limit / load shedding ([05.05](../tracks/node/05-api-design/05-rate-limiting)) | overload | reject early with 429 or 503 and `Retry-After` |
| Idempotency key ([05.04](../tracks/node/05-api-design/04-idempotency)) | duplicate requests | store the first result and replay it |
| Outbox ([09.05](../tracks/node/09-reliability/05-outbox-and-inbox)) | update data and publish an event | write both in one transaction, publish afterwards |
| Graceful shutdown ([09.04](../tracks/node/09-reliability/04-graceful-shutdown)) | deploys | stop accepting, finish in-flight work, then exit |
| Fallback / degradation | non-critical features | return cached or partial data, hide the feature |

## Retry storms

Retries multiply load exactly when a dependency is weak. With three layers each retrying three times, one failure becomes 27 calls. Use a **retry budget** (for example, retries may add at most 10 percent to traffic) and exponential backoff with full jitter: `sleep = random(0, min(cap, base * 2^attempt))`.

## Health and dependencies

- Liveness says "restart me". Readiness says "send me traffic". Keep them separate and keep dependency checks out of liveness ([lesson 10.03](../tracks/node/10-operations/03-health-checks)).
- A readiness check that fails when the database is down can take every instance out at once. Prefer degraded service where possible.

## Testing failure

- Inject faults in tests with fakes ([lesson 08.02](../tracks/node/08-testing/02-fakes-and-compensation)): timeouts, errors, duplicates, reordering.
- Rehearse in staging: kill instances, add latency, fill the disk.
- Write down the expected behavior first, then check it holds.
