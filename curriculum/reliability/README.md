# Reliability

Dependencies fail, processes restart and messages are delivered twice. This module builds the patterns that keep a service correct anyway: a job queue with retries and dead letters, a circuit breaker, a bounded cache with single-flight loading, graceful shutdown, and the transactional outbox with an idempotent inbox.

## Ideas that hold in every language

- Every background job can run more than once. Make handlers idempotent and record failures instead of retrying forever.
- A circuit breaker stops calling a failing dependency and probes it carefully.
- A cache needs a size bound and an expiry. Single-flight stops a stampede when a hot key expires.
- On shutdown, stop taking new work, finish in-flight work within a deadline, then exit.
- Write data and the event announcing it in one transaction (outbox). Receivers deduplicate by message id (inbox).

*Figure: the reliability patterns wrap a flaky dependency from both sides: callers use timeouts, retries and a breaker, background work goes through a durable queue, and events leave through an outbox.*

```mermaid
flowchart LR
    REQ["request"] --> CACHE["cache + single-flight"]
    CACHE -- "miss" --> BR["circuit breaker"]
    BR --> RET["timeout + retry with backoff"]
    RET --> DEP[("flaky dependency")]
    REQ --> TX["transaction writes data<br>and an outbox row"]
    TX --> RELAY["outbox relay"] --> Q[["job queue<br>retries, dead letters"]]
    Q --> W["worker with an idempotent inbox"]
    SIG["SIGTERM"] -. "drain in-flight work" .-> REQ
```

## Where languages differ

Concurrency primitives differ: promises and the event loop in Node.js, threads or `asyncio` in Python, goroutines, mutexes and channels in Go. The Go lessons run under the race detector.

## Lessons

<!-- generated:lessons -->
| Topic | Node.js | Python | Go |
|---|---|---|---|
| A job queue with retries and a dead-letter list | [09.01](../../tracks/node/09-reliability/01-job-queue/README.md) | [09.01](../../tracks/python/09-reliability/01-job-queue/README.md) | [09.01](../../tracks/go/09-reliability/01-job-queue/README.md) |
| Circuit breaker | [09.02](../../tracks/node/09-reliability/02-circuit-breaker/README.md) | [09.02](../../tracks/python/09-reliability/02-circuit-breaker/README.md) | [09.02](../../tracks/go/09-reliability/02-circuit-breaker/README.md) |
| LRU cache with TTL and single-flight loading | [09.03](../../tracks/node/09-reliability/03-lru-cache-single-flight/README.md) | [09.03](../../tracks/python/09-reliability/03-lru-cache-single-flight/README.md) | [09.03](../../tracks/go/09-reliability/03-lru-cache-single-flight/README.md) |
| Graceful shutdown | [09.04](../../tracks/node/09-reliability/04-graceful-shutdown/README.md) | [09.04](../../tracks/python/09-reliability/04-graceful-shutdown/README.md) | [09.04](../../tracks/go/09-reliability/04-graceful-shutdown/README.md) |
| Outbox and inbox: reliable messaging without distributed transactions | [09.05](../../tracks/node/09-reliability/05-outbox-and-inbox/README.md) | [09.05](../../tracks/python/09-reliability/05-outbox-and-inbox/README.md) | [09.05](../../tracks/go/09-reliability/05-outbox-and-inbox/README.md) |
<!-- /generated:lessons -->

## Go deeper

[Resilience patterns](../../guides/resilience-patterns.md), [async work and messaging](../../guides/async-work-and-messaging.md), [reliability and resilience resources](../../docs/learning-resources/reliability-and-resilience.md).
