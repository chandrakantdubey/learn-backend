# Latency percentiles and histograms

Averages hide the slow requests users notice. Report percentiles (p50, p95, p99) and store latencies in a histogram so memory stays constant however many requests you record.

## Concepts

- **Nearest-rank percentile** `p` of `n` sorted samples: the sample at 1-based rank `ceil(p / 100 * n)` (at least 1).
- **Exponential buckets** bound relative error. Bucket `i` covers values up to `base ** i`. With `base = 1.1` a reported percentile is within about 10 percent of the true value.
- Percentiles cannot be averaged. Merge histograms (add bucket counts) and compute from the merge.
- **Coordinated omission**: a load generator that waits for a slow reply before sending the next request stops sampling exactly when the system is slow. Correct by adding the samples that should have been taken during the stall.

## Your task

- `percentile(sorted_values, p)`: nearest rank; `None` for an empty list; `p = 0` gives the first element.
- `Histogram(base=1.1)` with `record(value)`, `count`, `percentile(p)`, `merge(other)` and `buckets` (a dict `{index: count}`). The bucket index of `v` is `max(0, ceil(log(v) / log(base)))`. `percentile(p)` returns `base ** index` of the bucket holding the nearest-rank sample, or `None` when empty.
- `correct_omission(samples, interval)`: after each sample `s > interval`, add `s - interval, s - 2 * interval, ...` while the value is `>= interval`. Return a new list in input order.

## Run

```bash
npm run py -- check 12.01
```

Background: [performance engineering](../../../../guides/performance-engineering.md), [JavaScript version](../../../node/12-performance/01-latency-percentiles/README.md).
