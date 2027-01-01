# Metrics in the Prometheus text format

Logs tell you what happened to one request. Metrics tell you how the whole system is behaving over time: request rate, error rate, latency distribution, queue depth. Prometheus scrapes a `/metrics` endpoint that returns plain text.

## The three types you need

- **Counter**: only goes up (requests served, errors). Query the *rate*.
- **Gauge**: goes up and down (in-flight requests, queue length, cache size).
- **Histogram**: counts observations into cumulative buckets (`le` = "less than or equal") plus `_sum` and `_count`. Lets you compute latency percentiles across all instances (`histogram_quantile`). Averages hide tail latency; percentiles do not.

## Text format

```text
# HELP http_requests_total Requests served
# TYPE http_requests_total counter
http_requests_total{method="GET",status="200"} 1027
http_requests_total{method="POST",status="500"} 3
# HELP http_request_duration_seconds Request latency
# TYPE http_request_duration_seconds histogram
http_request_duration_seconds_bucket{le="0.1"} 24054
http_request_duration_seconds_bucket{le="0.5"} 33444
http_request_duration_seconds_bucket{le="+Inf"} 144320
http_request_duration_seconds_sum 53423
http_request_duration_seconds_count 144320
```

## Concepts

- **Cardinality**: every distinct label combination is a separate time series stored forever. Label by `route` pattern (`/users/:id`), never by raw path or user id, or you will exhaust memory in the metrics system.
- Metric names: `[a-zA-Z_:][a-zA-Z0-9_:]*`; counters end in `_total`; durations use base units (seconds).
- Label values escape `\`, `"` and newline as `\\`, `\"`, `\n`.
- Histogram buckets are cumulative: each bucket counts everything `<=` its bound, and `+Inf` equals `_count`.
- Expose `/metrics` on an internal port or protect it; it reveals your traffic.

## Your task

`createRegistry()` returns `{ counter, gauge, histogram, render }`:

- `counter({ name, help, labelNames = [] })` returns `{ inc(labels = {}, by = 1) }`. Negative `by` throws `RangeError`.
- `gauge({ name, help, labelNames = [] })` returns `{ set(labels, value), inc(labels = {}, by = 1), dec(labels = {}, by = 1) }`. Note that `set` takes labels first; for an unlabeled gauge call `set({}, 5)`.
- `histogram({ name, help, labelNames = [], buckets })` returns `{ observe(labels, value) }`. Buckets must be strictly increasing finite numbers or `RangeError`. `+Inf` is implicit.
- Creating a metric with an invalid name, a duplicate name, or an invalid label name throws `Error`. Using a label key that is not in `labelNames`, or omitting one, throws `Error`.
- `render()` returns the text format: metrics in creation order, `# HELP` then `# TYPE`, then samples. Series appear in first-seen order, with labels in `labelNames` order. A metric with no samples prints only its `# HELP` / `# TYPE` lines (except an unlabeled counter or gauge, which prints `0`). Histogram series print every bucket (ascending, then `+Inf`), then `_sum`, then `_count`; the `le` label comes after the other labels. Output ends with a trailing newline. Numbers print via `String(n)`. Escape `HELP` text (`\` and newline) and label values.

## Run

```bash
npm run check -- 10.02
```

## Going deeper

[Testing, observability and operations](../../../../guides/testing-observability-operations.md).
