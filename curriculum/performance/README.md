# Performance

Performance work starts with measuring correctly. This module covers latency percentiles and histograms (and why averages lie), coordinated omission, Little's law, and why latency explodes as utilization approaches 100 percent.

## Ideas that hold in every language

- Report p50, p95 and p99 from histograms. Percentiles cannot be averaged across servers, but histograms can be merged.
- A load generator that waits for slow responses under-reports tail latency (coordinated omission).
- Little's law sizes pools: concurrency equals throughput times latency.
- Queueing delay grows without limit near saturation. Keep headroom.

*Figure: measuring correctly comes first: open-loop load, histograms and percentiles. Then queueing math explains the results and sizes the pools.*

```mermaid
flowchart LR
    L["load test at a fixed<br>arrival rate (open loop)"] --> H["record latency<br>in a histogram"]
    H --> P["p50, p95, p99<br>merged across servers"]
    P --> Q["Little's law:<br>concurrency = rate x latency"]
    Q --> S["size pools with headroom,<br>keep utilization below about 70%"]
```

## Where languages differ

The math is the same. Floating-point noise is the same too (`200 * 0.05` is not exactly `10` in any of them), so every track has to guard against it.

## Lessons

<!-- generated:lessons -->
| Topic | Node.js | Python | Go |
|---|---|---|---|
| Latency percentiles and histograms | [12.01](../../tracks/node/12-performance/01-latency-percentiles/README.md) | [12.01](../../tracks/python/12-performance/01-latency-percentiles/README.md) | [12.01](../../tracks/go/12-performance/01-latency-percentiles/README.md) |
| Queueing math: Little's law and a simulated queue | [12.02](../../tracks/node/12-performance/02-queueing-math/README.md) | [12.02](../../tracks/python/12-performance/02-queueing-math/README.md) | [12.02](../../tracks/go/12-performance/02-queueing-math/README.md) |
<!-- /generated:lessons -->

## Go deeper

[Performance engineering](../../guides/performance-engineering.md), [scalability and caching](../../guides/scalability-and-caching.md), [performance and scalability resources](../../docs/learning-resources/performance-and-scalability.md).
