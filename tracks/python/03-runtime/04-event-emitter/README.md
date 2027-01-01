# Event emitter

An event emitter decouples the code that announces something ("order paid") from the code that reacts. Node's `EventEmitter`, browser events, Django signals and many Python frameworks share the same small contract.

## Your task

`EventEmitter` with:

- `on(event, fn)` registers a listener and returns an **unsubscribe function**. The same function may be registered more than once and then runs once per registration.
- `once(event, fn)` registers a listener that is removed just before its first call. Returns an unsubscribe function too.
- `off(event, fn)` removes the **earliest** registration of `fn` for that event (a `once` wrapper counts as `fn`). Returns `True` if something was removed.
- `emit(event, *args)` calls each listener in registration order with `*args` and returns `True` if there was at least one listener. Listeners added or removed during an `emit` do not affect that same `emit` (iterate over a snapshot). An exception from a listener propagates immediately and stops later listeners.
- `listener_count(event)`.

## Run

```bash
npm run py -- check 03.04
```

Background: [JavaScript version](../../../node/03-node/04-event-emitter/README.md), [Node.js runtime guide](../../../../guides/node-runtime-guide.md).
