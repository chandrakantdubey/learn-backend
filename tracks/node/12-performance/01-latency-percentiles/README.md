# Latency percentiles and histograms

Averages hide the slow requests users actually notice. Report percentiles (p50, p95, p99) and store latencies in a histogram so memory stays constant no matter how many requests you record.

## Concepts

- **Percentile** `p`: the smallest recorded value such that at least `p` percent of samples are less than or equal to it (nearest-rank method: index `ceil(p/100 * n)`, 1-based).
- A **histogram with exponential buckets** keeps relative error bounded. Bucket `i` covers values up to `base^i`. With `base = 1.1` every reported percentile is within about 10 percent of the true value.
- Percentiles cannot be averaged. Two servers with p99 of 100 ms and 300 ms do not have a combined p99 of 200 ms. Merge histograms (add bucket counts) and compute from the merge.
- **Coordinated omission**: if the load generator waits for a slow response before sending the next request, it stops sampling exactly when the system is slow and under-reports tail latency. Correct by recording the requests that *should* have been sent during the stall.

## Your task

- `percentile(sortedValues, p)`: nearest-rank percentile of an ascending array. Return `undefined` for an empty array. `p = 0` returns the first element.
- `createHistogram({ base = 1.1 })` with `record(value)` (value > 0; values <= 1 go in bucket 0), `count`, `percentile(p)`, `merge(other)` and `buckets` (a plain object `{ index: count }`). The bucket index of `v` is `Math.max(0, Math.ceil(Math.log(v) / Math.log(base)))`. `percentile(p)` returns the upper bound `base ** index` of the bucket holding the nearest-rank sample, or `undefined` when empty.
- `correctOmission(samples, expectedIntervalMs)`: for each sample greater than the interval, add synthetic samples `s - interval, s - 2 * interval, ...` while the value is still `>= interval`. Return a new array containing the originals followed by synthetics, in input order per sample.

## Run

```bash
npm run check -- 12.01
```

## Going deeper

[Performance engineering](../../../../guides/performance-engineering.md).
