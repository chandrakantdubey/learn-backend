# Performance engineering

Practice: lessons [12](../curriculum/12-performance.md). Further reading: [Performance and scalability resources](../docs/learning-resources/performance-and-scalability.md).

## Method

1. Define the target as a percentile and a load ("p99 under 300 ms at 500 req/s").
2. Measure the current state with a realistic workload and data volume.
3. Find the bottleneck with a profile, not a guess.
4. Change one thing, measure again, keep or revert.
5. Add a regression check (benchmark in CI or a dashboard alert).

## Measure correctly

- Report percentiles from histograms ([lesson 12.01](../tracks/node/12-performance/01-latency-percentiles)). Merge histograms across instances instead of averaging percentiles.
- Avoid **coordinated omission**: open-loop load generators (fixed arrival rate) such as `k6` constant-arrival-rate or `wrk2` expose queueing. Closed-loop tools that wait for each reply hide it.
- Warm up first (JIT, caches, connection pools), then measure for long enough to include garbage collection and compaction cycles.
- Test near production: same data size, same network hops, same limits.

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

## Cost

Performance work has a price. Stop when the target is met. Compare the engineering cost with just adding capacity.
