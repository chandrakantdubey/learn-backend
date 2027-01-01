# Build an event emitter

`EventEmitter` underlies `http.Server`, streams, child processes and most Node libraries. Implementing a small one shows the sharp edges: listener removal during emit, one-shot listeners, and the special `error` event.

## Concepts

- Listeners run synchronously, in registration order, when `emit` is called.
- `emit` iterates over a snapshot of the listeners. A listener that removes itself (as `once` does) or another listener must not cause others to be skipped, and a listener added during `emit` does not run for the current event.
- Emitting `'error'` with no listener must throw the error instead of silently dropping it. An unobserved failure is the worst failure.
- A listener that throws propagates to the caller of `emit`; later listeners for that event do not run.
- Too many listeners on one event usually means a leak (listeners added per request and never removed).

## Your task

Implement the class `Emitter` without using `node:events`:

- `on(event, fn)` adds a listener and returns `this`.
- `once(event, fn)` adds a listener that runs at most once.
- `off(event, fn)` removes one registration of `fn` (the most recently added); removing a `once` wrapper by its original `fn` must work.
- `emit(event, ...args)` returns `true` if any listener ran, else `false`. For `'error'` with no listeners, throw the first argument if it is an `Error`, otherwise throw `new Error('Unhandled error')`.
- `listenerCount(event)`.

## Run

```bash
npm run check -- 03.04
```

## Going deeper

[Node.js runtime guide](../../../../guides/node-runtime-guide.md).
