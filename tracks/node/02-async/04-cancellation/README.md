# Cancellation with AbortSignal

A timeout that only stops *waiting* leaves the work running. A user who closes the tab, a request that exceeds its deadline, a server shutting down: each should stop the underlying work so sockets, queries and memory are released.

## Concepts

- `AbortController` creates a `signal`. Calling `controller.abort(reason)` sets `signal.aborted`, fires the `abort` event, and sets `signal.reason`.
- Pass `signal` to anything that supports it (`fetch`, `fs.promises`, `timers/promises`, `http.request`). Your own functions should accept one and check `signal.throwIfAborted()` between steps.
- `AbortSignal.timeout(ms)` and `AbortSignal.any([a, b])` build composite deadlines.
- Cancellation is cooperative: the work has to listen.

```js
const controller = new AbortController();
setTimeout(() => controller.abort(new Error('too slow')), 100);
await fetch(url, { signal: controller.signal });
```

## Your task

- `sleep(ms, signal)` resolves after `ms` or rejects with `signal.reason` as soon as the signal aborts (including if already aborted). Remove the listener and timer when done.
- `withDeadline(run, ms)` calls `run(signal)` where `signal` aborts after `ms` with a `TimeoutError` (`name === 'TimeoutError'`, as `AbortSignal.timeout` produces). It resolves with `run`'s result, or rejects with the abort reason if the deadline hits first. `run` must observe the signal; you must not let a late result win after the deadline.
- `firstSuccess(runs)` starts every `run(signal)` at once and resolves with the first fulfilled value, then aborts the signal given to the others. If all reject, reject with an `AggregateError`.

## Run

```bash
npm run check -- 02.04
```

## Going deeper

[Node.js runtime guide](../../../../guides/node-runtime-guide.md), [Async work and messaging](../../../../guides/async-work-and-messaging.md).
