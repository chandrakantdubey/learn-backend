# Graceful shutdown

On deploy, an orchestrator sends `SIGTERM`. A server that exits immediately drops every in-flight request. A graceful server stops accepting new work, lets current work finish within a deadline, then exits. Go's `http.Server.Shutdown(ctx)` does this for HTTP. The part you build here is the bookkeeping that any worker, queue consumer or custom server needs.

<!-- diagram:09-reliability/04-graceful-shutdown -->
*Figure: on SIGTERM the server stops accepting new work, lets in-flight requests finish within a deadline, and then exits. New requests during the drain get 503 so the load balancer retries elsewhere.*

```mermaid
sequenceDiagram
    participant O as Orchestrator
    participant S as Server
    participant W as In-flight requests
    O->>S: SIGTERM
    S->>S: draining = true, readiness fails
    Note over S: new requests get 503
    S->>W: wait for in-flight count to reach 0
    alt all finish before the deadline
        W-->>S: drained
        S->>O: exit 0
    else deadline passes
        S->>O: exit (remaining requests cut off)
    end
```
<!-- /diagram:09-reliability/04-graceful-shutdown -->

## Your task

`Tracker` (zero value ready to use, safe for concurrent use):

- `Start() bool` registers one unit of work and returns `true`. After shutdown has begun it returns `false` and registers nothing (the caller should answer 503).
- `Finish() error` marks one unit done. With nothing in flight it returns `ErrNothingInFlight`.
- `InFlight() int`.
- `Shutdown(timeout time.Duration) string` begins draining. It returns `"drained"` as soon as nothing is in flight (immediately if already idle) or `"timeout"` after `timeout`. It may be called again and behaves the same way.
- `Draining() bool` is true once `Shutdown` has been called.

Hint: keep a mutex-protected counter and a channel that is closed (replaced by a fresh one each time) whenever the count reaches zero, or use `sync.Cond` with a timer goroutine. Do not poll in a tight loop.

## Run

```bash
npm run go -- check 09.04
```

Background: [JavaScript version](../../../node/09-reliability/04-graceful-shutdown/README.md), [delivery and migrations](../../../../guides/delivery-and-migrations.md).
