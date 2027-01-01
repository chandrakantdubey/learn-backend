# Reliability and resilience

Systems fail in parts. Reliability work makes a partial failure stay partial: timeouts so nothing waits forever, retries that do not become storms, limits that shed load, and designs that degrade instead of collapsing.

## What to learn, in order

1. Failure modes: crashes, slowness (worse than crashes), partitions, partial failures, retry storms, thundering herds, cascading failure.
2. Timeouts, deadlines and cancellation: choosing values, propagating deadlines, never calling without a timeout.
3. Retries: which errors, how many, exponential backoff with jitter, retry budgets, idempotency.
4. Isolation: bulkheads, connection pool limits, queue bounds, per-tenant limits.
5. Load shedding and backpressure: rejecting early, priorities, bounded queues, why unbounded queues hide overload.
6. Circuit breakers, fallbacks and graceful degradation, and the danger of fallbacks that are never exercised.
7. Health checking and traffic management: liveness versus readiness, draining, rolling deployments, canaries.
8. Data safety: idempotent consumers, outbox, sagas, backups, restore drills, disaster recovery objectives (RPO and RTO).
9. Learning from failure: game days, chaos experiments, blameless postmortems.

## The Amazon Builders' Library

- [Timeouts, retries, and backoff with jitter](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/).
- [Exponential backoff and jitter](https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/): the experiment that shows why jitter matters.
- [Using load shedding to avoid overload](https://aws.amazon.com/builders-library/using-load-shedding-to-avoid-overload/).
- [Avoiding fallback in distributed systems](https://aws.amazon.com/builders-library/avoiding-fallback-in-distributed-systems/).
- [Making retries safe with idempotent APIs](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/).
- [Implementing health checks](https://aws.amazon.com/builders-library/implementing-health-checks/).

## Google SRE book chapters

- [Handling overload](https://sre.google/sre-book/handling-overload/) and [Addressing cascading failures](https://sre.google/sre-book/addressing-cascading-failures/).
- [Managing critical state: distributed consensus](https://sre.google/sre-book/managing-critical-state/).
- [Release engineering](https://sre.google/sre-book/release-engineering/).

## Patterns and papers

- [Circuit Breaker](https://martinfowler.com/bliki/CircuitBreaker.html) (Martin Fowler), [Azure architecture patterns](https://learn.microsoft.com/en-us/azure/architecture/patterns/) (retry, bulkhead, circuit breaker, queue-based load leveling and more).
- [The Tail at Scale](https://research.google/pubs/the-tail-at-scale/): why the slowest 1% dominates large fan-out systems, and hedged requests.
- [How Complex Systems Fail](https://how.complexsystems.fail/): eighteen short observations that change how you read an outage.
- [Queues don't fix overload](https://ferd.ca/queues-don-t-fix-overload.html) (Fred Hebert).
- [Netflix Hystrix wiki](https://github.com/Netflix/Hystrix/wiki): the design thinking behind a landmark resilience library, still worth reading.
- [Cloudflare post-mortems](https://blog.cloudflare.com/tag/post-mortem/): detailed, honest incident write-ups.

## Videos

- [How NOT to measure latency](https://www.youtube.com/watch?v=lJ8ydIuPFeU) (Gil Tene): why averages and naive load tests lie.
- [Debugging production systems](https://www.infoq.com/presentations/Debugging-Production-Systems/) (Bryan Cantrill, InfoQ).

## Practice in this repository

- Lessons: [02.03 retry with backoff](../../tracks/node/02-async/03-retry-with-backoff), [02.04 cancellation](../../tracks/node/02-async/04-cancellation), [05.05 rate limiting](../../tracks/node/05-api-design/05-rate-limiting), [module 09 (reliability)](../../curriculum/reliability/README.md).
- Projects: [reverse-proxy](../../projects/reverse-proxy/README.md), [llm-client](../../projects/llm-client/README.md), [smtp-mail](../../projects/smtp-mail/README.md) (retry queue), [billing](../../projects/billing/README.md) (dunning).
- Guides: [async work and messaging](../../guides/async-work-and-messaging.md), [resilience patterns](../../guides/resilience-patterns.md).
