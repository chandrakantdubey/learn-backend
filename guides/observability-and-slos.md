# Observability and SLOs

Practice: lessons [10](../curriculum/10-operations.md). Related: [Testing, observability and operations](testing-observability-operations.md). Further reading: [Observability resources](../docs/learning-resources/observability-and-operations.md).

## Signals

- **Logs**: discrete events. Structured JSON with a request id, no secrets, and levels used consistently.
- **Metrics**: numbers over time. Cheap to store and alert on. Keep label cardinality low (no user ids).
- **Traces**: one request across services, as spans with timing. Propagate context with the W3C `traceparent` header.

Logs explain one request, metrics tell you something is wrong, traces show where.

## What to measure

- **RED** for services: Rate, Errors, Duration.
- **USE** for resources: Utilization, Saturation, Errors.
- Record latency as a histogram and read percentiles ([lesson 12.01](../tracks/node/12-performance/01-latency-percentiles)), never only the mean.
- Add business metrics: signups, payments completed, jobs queued.

## SLIs, SLOs and error budgets

- **SLI**: a measurement of user experience, such as the share of requests that return non-5xx within 300 ms.
- **SLO**: a target for the SLI over a window, such as 99.9 percent over 30 days.
- **Error budget**: `1 - SLO`. At 99.9 percent over 30 days that is about 43 minutes of failure. If the budget is gone, slow releases and fix reliability. If much is left, ship faster.
- Pick SLOs from what users need, not from what the system currently achieves.

## Alerting

- Alert on symptoms users feel (error rate, latency, freshness), not on every cause (CPU).
- Page only when a human must act now. Everything else goes to a ticket or dashboard.
- Use **burn rate** alerts: a page when the budget burns 14 times faster than allowed over an hour, a ticket at 2 times over a day. This catches fast and slow failures with few false alarms.
- Every alert links to a runbook ([template](../docs/templates/runbook.md)).

## During and after incidents

1. Mitigate first (roll back, shed load, fail over). Diagnose later.
2. Keep a timeline as you go.
3. Write a blameless postmortem ([template](../docs/templates/postmortem.md)) with contributing factors and follow-up actions with owners.

## Health checks and dashboards

- One dashboard per service: RED metrics, dependencies, saturation, recent deploys marked on the graphs.
- Add synthetic checks for critical user journeys, run from outside your network.
