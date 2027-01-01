# Circuit breaker

When a dependency is failing, more calls make things worse and every caller waits for a timeout. A circuit breaker fails fast for a while, then lets a probe through.

States:

- **closed**: calls pass through. Count consecutive failures. At `threshold` failures, open.
- **open**: calls fail immediately with `CircuitOpenError`. After `reset_timeout` seconds, move to half-open.
- **half_open**: allow one trial call. Success closes the circuit and resets the count. Failure re-opens it and restarts the timeout. While the trial is in flight, other calls fail fast.

<!-- diagram:09-reliability/02-circuit-breaker -->
*Figure: the breaker opens after `threshold` consecutive failures, rejects calls while open, and lets one probe through after the reset timeout.*

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Closed
    Closed --> Open: threshold failures
    Open --> HalfOpen: timeout elapsed
    HalfOpen --> Closed: probe succeeds
    HalfOpen --> Open: probe fails
    state "Half open" as HalfOpen
    note right of Closed: calls pass through, a success resets the count
    note right of Open: calls fail fast, no request reaches the dependency
```
<!-- /diagram:09-reliability/02-circuit-breaker -->

## Your task

`CircuitBreaker(threshold, reset_timeout, now)` with:

- `call(fn)`: run `fn()` under the rules above, returning its result or re-raising its exception.
- `state` property: `"closed"`, `"open"` or `"half_open"`. The transition from open to half-open is time-based, so reading `state` after the timeout reports `"half_open"`.
- A success in the closed state resets the failure count.

## Run

```bash
npm run py -- check 09.02
```

Background: [JavaScript version](../../../node/09-reliability/02-circuit-breaker/README.md), [resilience patterns](../../../../guides/resilience-patterns.md).
