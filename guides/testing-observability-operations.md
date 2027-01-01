# Testing, Observability and Operations

A backend feature is not complete when its happy path works once. It is complete when its contract is supported by focused evidence, failures can be diagnosed, and someone can recover without guessing.

## Learning outcomes

- Choose tests by risk and behavior rather than aiming at an arbitrary coverage percentage.
- Make failure, concurrency and security cases repeatable.
- Use logs, metrics and traces to answer different operational questions.
- Define health, deployment, rollback and incident recovery in concrete terms.

## Test the behavior at the right boundary

Use a mix of test scopes:

| Test scope | Useful for | Common blind spot |
|---|---|---|
| Unit | Domain decisions, validation rules, retry policy, pure transformations | Framework wiring, SQL behavior, real concurrency |
| Component/integration | Routes, database constraints, transactions, serialization, auth middleware | Production-scale load and real external-provider behavior |
| Contract | Compatibility between API producer/consumer or service boundaries | Runtime capacity and operational recovery |
| End-to-end | A few critical user journeys through deployed components | Slow, brittle diagnosis if overused for every branch |
| Failure/chaos exercise | Timeout, crash, duplicate delivery, restart and recovery behavior | Only the injected scenario; not proof of every failure mode |

Test what matters to the risk. Keep fast, deterministic unit tests; use the real database engine when behavior depends on its constraints, isolation or locking. Stub external providers at a controlled boundary, then verify critical integration contracts separately. Avoid asserting private implementation details that refactors should be free to change. Coverage can expose untested code, but a percentage does not measure whether the important invariant or denied-access path was tested.

For a state-changing feature, include success, invalid request, missing resource, permission denial, domain conflict, dependency timeout and retry/duplicate behavior as applicable. Make time, randomness and external dependencies controllable. Give concurrency tests explicit synchronization so they test a race rather than relying on timing luck.

*Figure: most tests are fast unit tests, fewer are integration tests against real dependencies, and a handful check whole user journeys.*

```mermaid
flowchart TD
    E2E["end-to-end: a few critical journeys"] --- INT["integration: real database, real HTTP,<br>fakes for third parties"]
    INT --- UNIT["unit: many, fast, pure logic<br>clock and ids injected"]
```

## Logs, metrics and traces

- **Logs** explain a particular event. Use structured fields such as timestamp, severity, service, environment, request/trace ID, operation and safe error category. Do not log passwords, tokens, session IDs, secret headers, or unnecessary personal data. Sanitize untrusted text to prevent log injection.
- **Metrics** show aggregate behavior over time. Track request rate, error rate, latency distributions and saturation, plus domain signals such as job age or failed payments when useful. Keep labels low-cardinality; do not use user IDs, request IDs or arbitrary URLs as metric dimensions.
- **Traces** show how one request or job crossed service and dependency boundaries. Propagate trace context intentionally and ensure background work carries a correlation link without trusting it as identity or authorization.

Use a request/correlation identifier to join relevant events, but do not expose internal trace data as an access-control capability. Telemetry should be useful during failure and bounded in cost and retention.

## Health and graceful behavior

Separate liveness from readiness. Liveness should answer whether the process can continue or needs restart; making it depend on every downstream service can cause restart storms during a dependency outage. Readiness should answer whether this instance should receive new work. A startup probe can allow slow initialization without marking a healthy process dead. Define these checks for the actual runtime and deployment platform.

Set timeouts and resource limits on inbound requests and dependency calls. Bound retries, queues, payloads and concurrency. A graceful shutdown stops accepting work, drains or releases active requests/jobs within a deadline, closes resources and exits with a clear status. A health endpoint alone does not establish safe operation.

*Figure: during a dependency outage the service degrades instead of failing: readiness stays up, optional features turn off, and errors are fast and explicit.*

```mermaid
sequenceDiagram
    participant U as User
    participant S as Service
    participant R as Recommendations (down)
    U->>S: GET /product/7
    S->>R: recommendations (timeout 200 ms)
    R--xS: timeout, breaker opens
    S-->>U: 200 product page without recommendations
    Note over S: next requests skip the call<br>until the breaker probes again
```

## Deployments and recovery

For each service, record:

- supported runtime and configuration inputs, with secret rotation path;
- startup, readiness and shutdown behavior;
- migration and rollback/forward-recovery procedure;
- dependency timeouts, retry limits, queue/replay behavior and capacity assumptions;
- service-level objectives or an initial response/availability target appropriate to the project;
- alerts that point to a user-visible symptom and have a clear action;
- a runbook for the most likely incident and a way to verify recovery.

Use incremental deployment and expand/contract schema changes when old and new versions overlap. Feature flags can reduce the blast radius of a risky behavior change, but require ownership and cleanup. A rollback is only safe when data and external effects remain compatible; otherwise document forward recovery.

## Practice lab: dependency outage

Run the service with a local database and one deliberately failing downstream dependency. Add request timeout behavior, bounded retry policy, structured error logging and a metric for dependency failures and request latency. Check that readiness and liveness behave as intended, that the process does not retry without bound, and that a runbook explains the first diagnostic and recovery steps. Restore the dependency and verify the service recovers without manual data repair.

## Completion check

Show tests tied to important invariants and failure cases, a sample sanitized log, a small metric/trace plan and health semantics. Reproduce one dependency failure and recovery. A teammate should be able to follow your runbook to identify impact, mitigate it and verify recovery without needing undocumented knowledge.

## Primary references

- [OpenTelemetry documentation](https://opentelemetry.io/docs/)
- [Google SRE: monitoring distributed systems](https://sre.google/sre-book/monitoring-distributed-systems/)
- [Google SRE: alerting on SLOs](https://sre.google/workbook/alerting-on-slos/)
- [OWASP Logging Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)
- [Kubernetes probes](https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/)
