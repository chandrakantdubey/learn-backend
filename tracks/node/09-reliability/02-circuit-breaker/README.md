# Circuit breaker

When a dependency is down, calling it anyway makes everything worse: every request waits for a timeout, threads and connections pile up, retries add load, and your service fails too (a cascading failure). A circuit breaker notices repeated failures and fails fast for a while, giving the dependency room to recover.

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

## States

```text
          failures >= threshold
 CLOSED ----------------------------> OPEN
   ^                                    |
   | trial succeeds                     | resetMs elapsed
   |                                    v
   +------------------------------- HALF_OPEN
          trial fails -> back to OPEN
```

- **closed**: calls pass through; consecutive failures are counted. A success resets the count.
- **open**: calls are rejected immediately with `CircuitOpenError` without touching the dependency.
- **half-open**: after `resetMs`, allow a limited number of trial calls. If one succeeds, close. If it fails, open again for another `resetMs`.

## Concepts

- Count failures that mean "the dependency is unhealthy" (timeouts, 5xx, connection errors), not caller mistakes (4xx). Provide `isFailure(err)`.
- Pair with timeouts and bounded retries. A breaker alone does not fix slow calls.
- Give callers a fallback: cached data, a default, or a clear `503` with `Retry-After`.
- One breaker per dependency (or per host), not one global breaker.

## Your task

`createBreaker({ failureThreshold = 5, resetMs = 30000, halfOpenMax = 1, isFailure = () => true, now = Date.now })` returns `{ call(fn), state }`:

- `call(fn)` runs `fn()` (sync or async) and returns/rethrows its outcome.
- In `open`, until `resetMs` has passed since opening, reject with `CircuitOpenError` (provided) without calling `fn`.
- After `resetMs`, the state becomes `half_open` and at most `halfOpenMax` trial calls are in flight at once; extra concurrent calls get `CircuitOpenError`.
- A trial success closes the breaker and resets the failure count. A trial failure re-opens it and restarts the `resetMs` timer.
- Errors where `isFailure(err)` is false rethrow but do not count as failures (and count as success for trial purposes: the dependency answered).
- `state` is `'closed' | 'open' | 'half_open'`, computed from the clock (so it shows `half_open` once `resetMs` has passed even before the next call).

## Run

```bash
npm run check -- 09.02
```

## Going deeper

[Async work and messaging](../../../../guides/async-work-and-messaging.md), [Testing, observability and operations](../../../../guides/testing-observability-operations.md).
