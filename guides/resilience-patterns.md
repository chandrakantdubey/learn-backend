# Resilience patterns

Practice: lessons [09](../curriculum/reliability/README.md). Further reading: [Reliability and resilience resources](../docs/learning-resources/reliability-and-resilience.md).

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

*Figure: a call to a dependency passes through the resilience layers from the outside in. Each one has a bound, so a failure is contained instead of spreading.*

```mermaid
flowchart LR
    C["caller"] --> BH["bulkhead<br>own pool per dependency"]
    BH --> BR{"breaker open?"}
    BR -- "yes" --> FB["fallback or fast 503"]
    BR -- "no" --> TO["timeout from the caller's deadline"]
    TO --> RT["retry with backoff + jitter<br>idempotent calls only, budgeted"]
    RT --> D[("dependency")]
```

## Retry storms

Retries multiply load exactly when a dependency is weak. With three layers each retrying three times, one failure becomes 27 calls. Use a **retry budget** (for example, retries may add at most 10 percent to traffic) and exponential backoff with full jitter: `sleep = random(0, min(cap, base * 2^attempt))`.

*Figure: three layers that each retry three times turn one failing call into 27 calls. Retry at one layer only, with a budget.*

```mermaid
flowchart LR
    U["1 user request"] --> A["service A<br>3 attempts"]
    A --> B1["service B<br>3 attempts each"]
    B1 --> C1["service C<br>3 attempts each"]
    C1 --> X["27 calls hit C<br>while it is already failing"]
```

## Health and dependencies

- Liveness says "restart me". Readiness says "send me traffic". Keep them separate and keep dependency checks out of liveness ([lesson 10.03](../tracks/node/10-operations/03-health-checks)).
- A readiness check that fails when the database is down can take every instance out at once. Prefer degraded service where possible.

*Figure: exponential backoff with full jitter spreads retries out, so clients that failed together do not retry together.*

```mermaid
flowchart LR
    F1["attempt 1 fails"] --> W1["sleep random(0, 100 ms)"]
    W1 --> F2["attempt 2 fails"]
    F2 --> W2["sleep random(0, 200 ms)"]
    W2 --> F3["attempt 3 fails"]
    F3 --> W3["sleep random(0, 400 ms)"]
    W3 --> F4["attempt 4: succeed<br>or give up at the cap"]
```

## Testing failure

- Inject faults in tests with fakes ([lesson 08.02](../tracks/node/08-testing/02-fakes-and-compensation)): timeouts, errors, duplicates, reordering.
- Rehearse in staging: kill instances, add latency, fill the disk.
- Write down the expected behavior first, then check it holds.
