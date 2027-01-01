# Performance engineering

Practice: lessons [12](../curriculum/performance/README.md). Further reading: [Performance and scalability resources](../docs/learning-resources/performance-and-scalability.md).

## Method

1. Define the target as a percentile and a load ("p99 under 300 ms at 500 req/s").
2. Measure the current state with a realistic workload and data volume.
3. Find the bottleneck with a profile, not a guess.
4. Change one thing, measure again, keep or revert.
5. Add a regression check (benchmark in CI or a dashboard alert).

*Figure: performance work is a measurement loop: set a target, measure, profile, change one thing, and keep a regression check.*

```mermaid
flowchart LR
    T["target<br>p99 < 300 ms at 500 rps"] --> M["measure realistically"]
    M --> P["profile the bottleneck"]
    P --> C["change one thing"]
    C --> M2["measure again"]
    M2 -- "better" --> K["keep + add a regression check"]
    M2 -- "not better" --> R["revert"]
    K --> M
```

## Measure correctly

- Report percentiles from histograms ([lesson 12.01](../tracks/node/12-performance/01-latency-percentiles)). Merge histograms across instances instead of averaging percentiles.
- Avoid **coordinated omission**: open-loop load generators (fixed arrival rate) such as `k6` constant-arrival-rate or `wrk2` expose queueing. Closed-loop tools that wait for each reply hide it.
- Warm up first (JIT, caches, connection pools), then measure for long enough to include garbage collection and compaction cycles.
- Test near production: same data size, same network hops, same limits.

*Figure: a closed-loop load generator waits for each reply, so it stops sending during a stall and the stall barely shows in the results. An open-loop generator keeps sending at the planned rate and measures the queueing.*

```mermaid
sequenceDiagram
    participant G as Closed-loop generator
    participant S as Server
    G->>S: request 1
    S-->>G: reply after 2 s (stall)
    Note over G: no requests sent during the stall:<br>one slow sample instead of hundreds
    G->>S: request 2
    S-->>G: reply after 5 ms
```

## Where time goes

- **Queueing** dominates near saturation ([lesson 12.02](../tracks/node/12-performance/02-queueing-math)). Keep utilization below roughly 70 percent on latency-sensitive paths.
- **Database**: missing indexes, N+1 queries, large result sets, lock contention. Use `EXPLAIN ANALYZE` ([lesson 06.07](../tracks/node/06-databases/07-indexes-and-explain)).
- **Network**: round trips, connection setup, payload size. Reuse connections (keep-alive, pools), compress, batch.
- **Serialization**: large JSON parsing blocks the Node event loop. Stream or paginate.
- **Memory**: allocation churn and leaks lead to garbage collection pauses.

## Node.js specifics

- The event loop runs JavaScript on one thread. A long synchronous task delays every request. Track event loop delay (`perf_hooks.monitorEventLoopDelay`).
- Move CPU-heavy work to worker threads or a separate service.
- Profile with `node --cpu-prof` or `--inspect` and a flame graph. Heap snapshots find leaks.
- Prefer streams for large bodies and files so memory stays flat.
- Size connection pools to the database's capacity, not to the number of requests.

## Tail latency

- Fan-out amplifies tails: if a request waits for 100 backends that each exceed p99 1 percent of the time, about 63 percent of requests see at least one slow backend.
- Mitigate with timeouts, hedged requests (send a second request after the p95 time, cancel the loser), and removing slow nodes from rotation.
- Cap queue length and shed load instead of letting latency grow without limit.

*Figure: fan-out makes tail latency common: if each of 100 backends is slow 1 percent of the time, about 63 percent of requests wait for at least one slow backend.*

```mermaid
flowchart LR
    R["request"] --> B1["backend 1"]
    R --> B2["backend 2"]
    R --> BN["... backend 100"]
    B1 --> W["wait for all"]
    B2 --> W
    BN --> W
    W --> P["P(at least one slow) =<br>1 - 0.99^100 = 63%"]
```

## Cost

Performance work has a price. Stop when the target is met. Compare the engineering cost with just adding capacity.
