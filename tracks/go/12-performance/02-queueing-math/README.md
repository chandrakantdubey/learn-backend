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

- **Little's law**: `L = lambda * W`. The average number of items in a system equals the arrival rate times the average time each spends in it. It holds for any stable system. Use it to size worker and connection pools.
- **Utilization** `rho = lambda / mu`, where `mu` is the service rate. At `rho >= 1` the queue grows without limit.
- **M/M/1** (random arrivals, random service times, one server): average time in system `W = 1 / (mu - lambda)`, average number in system `L = rho / (1 - rho)`. At 50 percent utilization `W` is twice the service time. At 90 percent it is ten times.
- `math/rand/v2` with a fixed seed (`rand.New(rand.NewPCG(1, 2))`) is deterministic, so a simulation can be tested.

## Your task

- `LittlesLaw(arrivalRate, timeInSystem float64) float64`.
- `PoolSize(requestsPerSecond, secondsPerRequest, headroom float64) int` returns the smallest whole pool size covering the load plus a `headroom` fraction (`0.25` means 25 percent). Guard against float noise: `200 * 0.05` is not exactly `10`.
- `MM1(arrivalRate, serviceRate float64) MM1Result` with fields `Utilization`, `Stable`, `AvgInSystem`, `AvgTimeInSystem` and `AvgWait` (`AvgTimeInSystem - 1/serviceRate`). When `arrivalRate >= serviceRate`, only `Utilization` is set and `Stable` is false.
- `SimulateQueue(arrivals, services []float64) (waits, departures []float64)` simulates one FIFO server. `arrivals` are ascending arrival times, `services` the matching durations. Both results are non-nil.

## Run

```bash
npm run go -- check 12.02
```

Background: [Node.js version](../../../node/12-performance/02-queueing-math/README.md), [performance engineering](../../../../guides/performance-engineering.md).
