# Latency percentiles and histograms

Averages hide the slow requests users notice. Report percentiles (p50, p95, p99) and store latencies in a histogram so memory stays constant however many requests you record.

<!-- diagram:12-performance/01-latency-percentiles -->
*Figure: a histogram counts samples in exponential buckets, so memory stays fixed and each reported percentile is within one bucket of the true value. Histograms from several servers add up, percentiles do not.*

```mermaid
flowchart LR
    S["latency samples (ms)"] --> H["bucket i holds values up to base^i<br>base 1.1: at most 10% error"]
    H --> P["p99: walk buckets until the count<br>reaches ceil(0.99 x total)"]
    H1["server 1 histogram"] --> M["merge: add bucket counts"]
    H2["server 2 histogram"] --> M
    M --> P2["p99 of the whole fleet"]
    X["average of two p99 values"] -. "wrong answer" .-> P2
```
<!-- /diagram:12-performance/01-latency-percentiles -->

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
