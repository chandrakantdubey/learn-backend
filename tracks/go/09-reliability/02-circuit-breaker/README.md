# Circuit breaker

When a dependency is failing, more calls make things worse and every caller waits for a timeout. A circuit breaker fails fast for a while, then lets a probe through.

States:

- **closed**: calls pass through. Count consecutive failures. At `threshold` failures, open.
- **open**: calls fail immediately with `ErrOpen`. After `reset`, the state becomes half-open.
- **half_open**: allow one trial call. Success closes the circuit and resets the count. Failure re-opens it and restarts the timer. While the trial is running, other calls fail fast with `ErrOpen`.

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

`NewBreaker(threshold int, reset time.Duration, now func() time.Time) *Breaker`:

- `Call(fn func() error) error` runs `fn` under the rules above and returns its error, or `ErrOpen`.
- `State() string` returns `"closed"`, `"open"` or `"half_open"`. The open to half-open transition is time-based, so reading `State()` after the timeout reports `"half_open"`.
- A success in the closed state resets the failure count.

Do not hold a mutex while `fn` runs, but make the type safe for concurrent use.

## Run

```bash
npm run go -- check 09.02
```

Background: [circuit breaker in JavaScript](../../../node/09-reliability/02-circuit-breaker/README.md), [resilience patterns](../../../../guides/resilience-patterns.md).
