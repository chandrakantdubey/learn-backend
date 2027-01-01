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

`NewRegistry()` returns a `*Registry` with `Counter(name, help) (*Counter, error)`, `Gauge(name, help) (*Gauge, error)`, `Histogram(name, help string, buckets []float64) (*Histogram, error)` and `Render() string`. Registering a name twice returns an error. Labels are `map[string]string` (nil means none).

- `Counter.Inc(amount float64, labels map[string]string) error`: a negative amount is an error.
- `Gauge`: `Set(v float64, labels)`, `Add(delta float64, labels)`.
- `Histogram.Observe(v float64, labels)`. `buckets` is ascending. A value falls into every bucket whose bound is `>= v` (cumulative). `+Inf` always exists.
- `Render` sorts metrics by name. Within a metric, series are sorted by their label text. Labels print as `{a="1",b="2"}` sorted by label name and are left out when empty. Escape `\`, `"` and newline in label values as `\\`, `\"` and `\n`.
- A histogram series prints its `_bucket` lines in bound order (with `le` as the **last** label), then `+Inf`, then `_sum` and `_count`.
- Numbers print with `strconv.FormatFloat(v, 'f', -1, 64)`: `3`, not `3.0`; `0.65`.
- A metric with no series prints only its `# HELP` and `# TYPE` lines. The output ends with a newline (and is `""` with no metrics).

## Run

```bash
npm run go -- check 10.02
```

Background: [JavaScript version](../../../node/10-operations/02-prometheus-metrics/README.md), [observability and SLOs](../../../../guides/observability-and-slos.md).
