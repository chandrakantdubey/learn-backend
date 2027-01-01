# Queueing math: Little's law and a simulated queue

Latency rises sharply as a server approaches full utilization. A few formulas predict this, and a small simulation confirms them.

<!-- diagram:12-performance/02-queueing-math -->
*Figure: average time in an M/M/1 system is `1 / (mu - lambda)`, so it is twice the service time at 50 percent utilization and grows without bound as utilization approaches 100 percent.*

```mermaid
flowchart LR
    U50["50% busy<br>time in system = 2 x service"] --> U80["80% busy<br>5 x service"]
    U80 --> U90["90% busy<br>10 x service"]
    U90 --> U99["99% busy<br>100 x service"]
    U99 --> U100["100% busy<br>queue grows forever"]
```
<!-- /diagram:12-performance/02-queueing-math -->

## Concepts

- **Little's law**: `L = lambda * W`. Average items in the system equals arrival rate times average time in the system. It holds for any stable system and any distribution. Use it to size connection pools: concurrency needed = requests per second times seconds per request.
- **Utilization** `rho = lambda / mu`, where `mu` is the service rate. At `rho >= 1` the queue grows without bound.
- **M/M/1** (Poisson arrivals, exponential service, one server): average time in system `W = 1 / (mu - lambda)`, average number in system `L = rho / (1 - rho)`. At 50 percent utilization `W` is twice the service time. At 90 percent it is ten times. At 99 percent it is 100 times.
- A deterministic simulation with injected random numbers lets you test behavior without flaky timing.

## Your task

- `littlesLaw({ arrivalRate, timeInSystem })` returns the average number in the system.
- `poolSize({ requestsPerSecond, secondsPerRequest, headroom = 0 })` returns the smallest integer pool size that covers the load with extra `headroom` fraction (`0.25` means 25 percent), using `Math.ceil`.
- `mm1({ arrivalRate, serviceRate })` returns `{ utilization, avgInSystem, avgTimeInSystem, avgWait }` where `avgWait = avgTimeInSystem - 1 / serviceRate`. If `arrivalRate >= serviceRate` return `{ utilization, stable: false }`, else include `stable: true`.
- `simulateQueue({ arrivals, services })`: single server, FIFO. `arrivals` are ascending arrival times, `services` the matching service durations. Return `{ waits, departures }` where `waits[i]` is the time customer `i` waited before service started and `departures[i]` is when they left.

## Run

```bash
npm run check -- 12.02
```

## Going deeper

[Performance engineering](../../../../guides/performance-engineering.md), [Scalability and caching](../../../../guides/scalability-and-caching.md).
