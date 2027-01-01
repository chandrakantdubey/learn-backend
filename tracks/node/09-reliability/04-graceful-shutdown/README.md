# Graceful shutdown

Deploys, autoscaling and `kubectl delete pod` all send your process `SIGTERM`. If the process exits immediately, every in-flight request fails (clients see resets and 502s). Graceful shutdown means: stop taking new work, finish the work in progress, release resources, then exit, with a deadline.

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

## Sequence

1. Mark the instance as shutting down. Readiness probes now fail so the load balancer stops routing here.
2. Stop accepting new connections: `server.close()`.
3. Close idle keep-alive connections (`server.closeIdleConnections()`). Otherwise `close()` waits for them to time out.
4. Let in-flight requests finish.
5. Close databases, queues and other resources (after the HTTP server, since requests use them).
6. If requests are still running after the deadline, destroy the remaining sockets (`server.closeAllConnections()`) and exit anyway. A hung request must not block the deploy forever.
7. Exit with code 0 (graceful) or non-zero (forced).

```js
process.on('SIGTERM', async () => { const { forced } = await shutdown.run(); process.exit(forced ? 1 : 0); });
```

## Concepts

- `server.close()` stops listening and calls back once all connections are gone. It does not by itself end keep-alive connections that are idle.
- Make the shutdown function idempotent: signals can arrive twice, and a second call must not start a second sequence.
- Set the deadline below your orchestrator's kill timeout (Kubernetes default `terminationGracePeriodSeconds: 30`).

## Your task

`createShutdown(server, { timeoutMs = 10000, onClose = async () => {} })` returns `{ run(), isShuttingDown }`:

- `run()` starts the sequence once (later calls return the same promise) and resolves `{ forced: boolean }`.
- Order: set `isShuttingDown = true` immediately, `server.close()`, `server.closeIdleConnections()`, wait for in-flight requests to complete, then `await onClose()`.
- If the server has not finished within `timeoutMs`, call `server.closeAllConnections()`, still run `onClose()`, and resolve with `forced: true`. Do not leave timers running after you resolve.
- If `onClose` throws, still resolve (with the `forced` value so far) and record the error as `error` on the result.

## Run

```bash
npm run check -- 09.04
```

## Going deeper

[Async work and messaging](../../../../guides/async-work-and-messaging.md), [Testing, observability and operations](../../../../guides/testing-observability-operations.md).
