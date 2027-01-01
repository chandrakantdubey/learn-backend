# Observability and SLOs

Practice: lessons [10](../curriculum/operations/README.md). Related: [Testing, observability and operations](testing-observability-operations.md). Further reading: [Observability resources](../docs/learning-resources/observability-and-operations.md).

## Signals

- **Logs**: discrete events. Structured JSON with a request id, no secrets, and levels used consistently.
- **Metrics**: numbers over time. Cheap to store and alert on. Keep label cardinality low (no user ids).
- **Traces**: one request across services, as spans with timing. Propagate context with the W3C `traceparent` header.

Logs explain one request, metrics tell you something is wrong, traces show where.

*Figure: logs, metrics and traces answer different questions, and a shared request id ties them together.*

```mermaid
flowchart LR
    REQ["request id r-81"] --> LOG["logs: what happened<br>in this request"]
    REQ --> TR["traces: where the time went<br>across services"]
    SVC["every request"] --> MET["metrics: how many, how fast,<br>how many failed"]
    MET --> AL["alert: something is wrong"]
    AL --> TR
    TR --> LOG
```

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

*Figure: an SLO of 99.9 percent over 30 days leaves an error budget of about 43 minutes. The remaining budget decides whether the team ships features or fixes reliability.*

```mermaid
flowchart LR
    SLI["SLI: good requests / all requests"] --> SLO["SLO: 99.9% over 30 days"]
    SLO --> EB["error budget: 0.1% = 43 min"]
    EB --> D{"budget left?"}
    D -- "yes" --> SHIP["ship normally"]
    D -- "no" --> FIX["freeze risky releases,<br>work on reliability"]
```

## Alerting

- Alert on symptoms users feel (error rate, latency, freshness), not on every cause (CPU).
- Page only when a human must act now. Everything else goes to a ticket or dashboard.
- Use **burn rate** alerts: a page when the budget burns 14 times faster than allowed over an hour, a ticket at 2 times over a day. This catches fast and slow failures with few false alarms.
- Every alert links to a runbook ([template](../docs/templates/runbook.md)).

*Figure: burn-rate alerts page for fast budget loss and open a ticket for slow loss, instead of alerting on every error spike.*

```mermaid
flowchart TD
    E["error rate measured"] --> F{"burning 14x faster than allowed<br>over 1 hour?"}
    F -- "yes" --> PAGE["page on-call now"]
    F -- "no" --> S{"burning 2x faster<br>over 1 day?"}
    S -- "yes" --> TICKET["open a ticket"]
    S -- "no" --> NOTHING["no alert"]
```

## During and after incidents

1. Mitigate first (roll back, shed load, fail over). Diagnose later.
2. Keep a timeline as you go.
3. Write a blameless postmortem ([template](../docs/templates/postmortem.md)) with contributing factors and follow-up actions with owners.

*Figure: during an incident, mitigation comes before diagnosis, and the written timeline becomes the postmortem.*

```mermaid
flowchart LR
    AL["alert"] --> ACK["acknowledge,<br>start a timeline"]
    ACK --> IMP["assess user impact"]
    IMP --> MIT["mitigate first:<br>roll back, shed load, fail over"]
    MIT --> VER["verify recovery"]
    VER --> PM["blameless postmortem<br>actions with owners"]
```

## Health checks and dashboards

- One dashboard per service: RED metrics, dependencies, saturation, recent deploys marked on the graphs.
- Add synthetic checks for critical user journeys, run from outside your network.
