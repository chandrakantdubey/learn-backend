# Operations

A service you cannot see into is a service you cannot fix. This module builds the three signals every production service needs: structured logs with secrets redacted, Prometheus metrics (counters, gauges, histograms), and health checks that tell an orchestrator whether to restart you or stop sending traffic.

## Ideas that hold in every language

- Logs are JSON lines with a fixed set of fields. Redact by key name before writing. Never log tokens, passwords or cookies.
- Metrics are cheap numbers: request rate, errors and latency histograms. Keep label cardinality low.
- Liveness means "restart me". Readiness means "send me traffic". Keep dependency checks out of liveness, and mark optional dependencies so they degrade instead of failing readiness.

*Figure: a service emits three signals for different consumers: logs for people investigating one request, metrics for dashboards and alerts, health endpoints for the orchestrator.*

```mermaid
flowchart LR
    SVC["service"] --> LOGS["JSON log lines<br>secrets redacted"]
    SVC --> MET["GET /metrics<br>counters, gauges, histograms"]
    SVC --> HEALTH["/livez and /readyz"]
    LOGS --> LS[("log storage<br>search one request")]
    MET --> PROM[("Prometheus<br>dashboards, alerts")]
    HEALTH --> ORCH["orchestrator<br>restart or stop traffic"]
```

## Where languages differ

Node.js has no standard logger, Python has `logging`, Go has `log/slog`. The lessons build the format by hand so the rules are visible, and the Prometheus text format is identical everywhere.

## Lessons

<!-- generated:lessons -->
| Topic | Node.js | Python | Go |
|---|---|---|---|
| Structured logging | [10.01](../../tracks/node/10-operations/01-structured-logging/README.md) | [10.01](../../tracks/python/10-operations/01-structured-logging/README.md) | [10.01](../../tracks/go/10-operations/01-structured-logging/README.md) |
| Metrics in the Prometheus text format | [10.02](../../tracks/node/10-operations/02-prometheus-metrics/README.md) | [10.02](../../tracks/python/10-operations/02-prometheus-metrics/README.md) | [10.02](../../tracks/go/10-operations/02-prometheus-metrics/README.md) |
| Liveness, readiness and health checks | [10.03](../../tracks/node/10-operations/03-health-checks/README.md) | [10.03](../../tracks/python/10-operations/03-health-checks/README.md) | [10.03](../../tracks/go/10-operations/03-health-checks/README.md) |
<!-- /generated:lessons -->

## Go deeper

[Observability and SLOs](../../guides/observability-and-slos.md), [observability and operations resources](../../docs/learning-resources/observability-and-operations.md), [runbook template](../../docs/templates/runbook.md).
