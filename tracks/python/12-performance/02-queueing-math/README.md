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
- A simulation with a seeded random generator is deterministic, so it can be tested.

## Your task

- `littles_law(arrival_rate, time_in_system)` returns the average number in the system.
- `pool_size(requests_per_second, seconds_per_request, headroom=0)` returns the smallest whole pool size covering the load plus a `headroom` fraction (`0.25` means 25 percent). Guard against float noise: `200 * 0.05` is not exactly `10.0`.
- `mm1(arrival_rate, service_rate)` returns `{"utilization", "stable"}` and, when stable, also `"avg_in_system"`, `"avg_time_in_system"` and `"avg_wait"` (`avg_time_in_system - 1 / service_rate`). It is unstable when `arrival_rate >= service_rate`.
- `simulate_queue(arrivals, services)` simulates one FIFO server. `arrivals` are ascending arrival times and `services` the matching service durations. Return `{"waits", "departures"}` as lists: the time each customer waited before service, and when each left.

## Run

```bash
npm run py -- check 12.02
```

Background: [Node.js version](../../../node/12-performance/02-queueing-math/README.md), [performance engineering](../../../../guides/performance-engineering.md).
