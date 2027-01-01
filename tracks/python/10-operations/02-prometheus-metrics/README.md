# Prometheus metrics

Metrics are numbers over time. Prometheus scrapes a text page where each line is `name{label="value"} number`. Three types cover most needs: **counters** only go up (requests served), **gauges** go up and down (queue depth), and **histograms** count observations into cumulative buckets (latency).

## Output format

```text
# HELP http_requests_total Requests served.
# TYPE http_requests_total counter
http_requests_total{method="GET",status="200"} 3
# HELP latency_seconds Request latency.
# TYPE latency_seconds histogram
latency_seconds_bucket{le="0.1"} 1
latency_seconds_bucket{le="+Inf"} 2
latency_seconds_sum 0.65
latency_seconds_count 2
```

## Your task

`Registry` with `counter(name, help)`, `gauge(name, help)` and `histogram(name, help, buckets)`, each returning a metric object, and `render()` returning the full text (ending with a newline).

- Counter: `inc(amount=1, **labels)`. A negative amount raises `ValueError`.
- Gauge: `set(value, **labels)`, `inc(amount=1, **labels)`, `dec(amount=1, **labels)`.
- Histogram: `observe(value, **labels)`. `buckets` is an ascending list of upper bounds. A value falls into every bucket whose bound is `>= value` (cumulative). `+Inf` always exists.
- Registering the same name twice raises `ValueError`.
- `render()` sorts metrics by name. Within a metric, series are sorted by their label text. Labels print as `{a="1",b="2"}` sorted by label name, and are left out when empty. Escape `\`, `"` and newline in label values as `\\`, `\"` and `\n`.
- A histogram series prints its `_bucket` lines in bound order (with `le` added **as the last label**), then `+Inf`, then `_sum` and `_count`.
- Numbers print without a trailing `.0` for whole values (`3`, not `3.0`) and otherwise with `repr` precision (`0.65`).
- A metric with no series prints only its `# HELP` and `# TYPE` lines.

## Run

```bash
npm run py -- check 10.02
```

Background: [JavaScript version](../../../node/10-operations/02-prometheus-metrics/README.md), [observability and SLOs](../../../../guides/observability-and-slos.md).
