# Latency percentiles and histograms

Averages hide the slow requests users notice. Report percentiles (p50, p95, p99) and store latencies in a histogram so memory stays constant however many requests you record.

## Concepts

- **Nearest-rank percentile** `p` of `n` sorted samples: the sample at 1-based rank `ceil(p / 100 * n)` (at least 1).
- **Exponential buckets** bound relative error. Bucket `i` covers values up to `base^i`. With `base = 1.1` a reported percentile is within about 10 percent of the true value.
- Percentiles cannot be averaged. Merge histograms (add bucket counts) and compute from the merge.
- **Coordinated omission**: a load generator that waits for a slow reply before sending the next request stops sampling exactly when the system is slow. Correct by adding the samples that should have been taken during the stall.

## Your task

- `Percentile(sorted []float64, p float64) (float64, bool)`: nearest rank; `false` for an empty slice; `p = 0` gives the first element.
- `NewHistogram(base float64) *Histogram` with `Record(v float64)`, `Count() int`, `Percentile(p float64) (float64, bool)`, `Merge(other *Histogram)` and `Buckets() map[int]int` (a copy). The bucket index of `v` is `max(0, ceil(log(v) / log(base)))`. `Percentile` returns `math.Pow(base, index)` for the bucket holding the nearest-rank sample, or `false` when empty.
- `CorrectOmission(samples []float64, interval float64) []float64`: after each sample `s > interval`, add `s - interval, s - 2*interval, ...` while the value is `>= interval`. Return a new slice in input order.

## Run

```bash
npm run go -- check 12.01
```

Background: [performance engineering](../../../../guides/performance-engineering.md), [JavaScript version](../../../node/12-performance/01-latency-percentiles/README.md).
