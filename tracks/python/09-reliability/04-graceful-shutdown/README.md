# Graceful shutdown

On deploy, an orchestrator sends `SIGTERM`. A server that exits immediately drops every in-flight request. A graceful server stops accepting new work, lets current work finish within a deadline, then exits. The part you build here is the bookkeeping that every framework needs.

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
