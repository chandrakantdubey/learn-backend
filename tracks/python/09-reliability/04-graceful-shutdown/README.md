# Graceful shutdown

On deploy, an orchestrator sends `SIGTERM`. A server that exits immediately drops every in-flight request. A graceful server stops accepting new work, lets current work finish within a deadline, then exits. The part you build here is the bookkeeping that every framework needs.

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

`Tracker` (thread-safe):

- `start()` registers one unit of work and returns `True`. After shutdown has begun it returns `False` and registers nothing (the caller should answer 503).
- `finish()` marks one unit done. Calling it with nothing in flight raises `RuntimeError("nothing in flight")`.
- `in_flight` is the number of units currently running.
- `shutdown(timeout)` begins draining. It returns `"drained"` as soon as nothing is in flight (immediately if already idle) or `"timeout"` after `timeout` seconds. Calling it again is allowed and behaves the same way. Use `threading.Condition` and `wait_for`.
- `draining` is `True` once `shutdown` has been called.

## Run

```bash
npm run py -- check 09.04
```

Background: [JavaScript version](../../../node/09-reliability/04-graceful-shutdown/README.md), [delivery and migrations](../../../../guides/delivery-and-migrations.md).
