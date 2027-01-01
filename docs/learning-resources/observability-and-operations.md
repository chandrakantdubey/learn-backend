# Observability and operations

You cannot fix what you cannot see. Observability is the ability to ask new questions of a running system without shipping new code; operations is what you do with the answers: alert, respond, learn.

## What to learn, in order

1. The three signals: logs (events), metrics (aggregates), traces (request paths), and how they complement each other.
2. Instrumentation: structured logs, correlation ids, metric types (counter, gauge, histogram), cardinality limits, trace context propagation.
3. What to measure: the four golden signals, RED (rate, errors, duration) for services, USE (utilization, saturation, errors) for resources.
4. Service level indicators, objectives and error budgets; alerting on symptoms and burn rate rather than causes.
5. Dashboards that answer questions; avoiding vanity charts.
6. Incident response: roles, communication, mitigation before diagnosis, timelines.
7. Post-incident learning: blameless postmortems, contributing factors, action items that get done.
8. Debugging in production: sampling, profiling, flame graphs, dynamic tracing, feature flags for diagnosis.
9. Runbooks, on-call health, toil reduction, capacity planning.

## Official documentation

- [OpenTelemetry documentation](https://opentelemetry.io/docs/).
- [Prometheus overview](https://prometheus.io/docs/introduction/overview/), [exposition formats](https://prometheus.io/docs/instrumenting/exposition_formats/), [metric and label naming](https://prometheus.io/docs/practices/naming/).
- [Grafana documentation](https://grafana.com/docs/).
- [The Twelve-Factor App: logs](https://12factor.net/logs).

## Google SRE book and workbook

- [Monitoring distributed systems](https://sre.google/sre-book/monitoring-distributed-systems/) (the four golden signals).
- [Service level objectives](https://sre.google/sre-book/service-level-objectives/), [implementing SLOs](https://sre.google/workbook/implementing-slos/), [alerting on SLOs](https://sre.google/workbook/alerting-on-slos/).
- [Managing incidents](https://sre.google/sre-book/managing-incidents/) and [postmortem culture](https://sre.google/sre-book/postmortem-culture/).

## Methods and articles

- [The USE Method](https://www.brendangregg.com/usemethod.html) (Brendan Gregg) and [The RED Method](https://grafana.com/blog/2018/08/02/the-red-method-how-to-instrument-your-services/) (Tom Wilkie).
- [Dapper, a large-scale distributed systems tracing infrastructure](https://research.google/pubs/dapper-a-large-scale-distributed-systems-tracing-infrastructure/): the paper behind modern tracing.
- [Charity Majors' blog](https://charity.wtf/): observability, on-call and engineering culture.
- [Blameless postmortems](https://www.etsy.com/codeascraft/blameless-postmortems) (Etsy), [PagerDuty incident response documentation](https://response.pagerduty.com/), [Atlassian incident management handbook](https://www.atlassian.com/incident-management/handbook).
- [Flame graphs](https://www.brendangregg.com/flamegraphs.html) and [Linux performance](https://www.brendangregg.com/linuxperf.html) (Brendan Gregg).

## Videos

- [Linux Performance Tools](https://www.youtube.com/watch?v=FJW8nGV4jxY) (Brendan Gregg, part 1).
- [Debugging under fire](https://speakerdeck.com/bcantrill/debugging-under-fire-keeping-your-head-when-systems-have-lost-their-mind) (Bryan Cantrill, slides) and [Debugging microservices in production](https://www.infoq.com/presentations/debugging-microservices-production/).

## Practice in this repository

- Lessons: [module 10 (operations)](../../curriculum/operations/README.md): structured logging, Prometheus metrics, health checks; [09.04 graceful shutdown](../../tracks/node/09-reliability/04-graceful-shutdown).
- Guides: [testing, observability and operations](../../guides/testing-observability-operations.md), [observability and SLOs](../../guides/observability-and-slos.md).
- Templates: [runbook](../templates/runbook.md), [postmortem](../templates/postmortem.md).
