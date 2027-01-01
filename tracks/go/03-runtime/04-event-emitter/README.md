# Event emitter

An event emitter decouples the code that announces something ("order paid") from the code that reacts. Node's `EventEmitter`, browser events and many framework hook systems share the same small contract. In Go you would often use channels, but callbacks are still common for in-process hooks and plugins.

## Your task

`Emitter` (zero value ready to use, safe for concurrent use):

- `On(event string, fn func(args ...any)) (off func())` registers a listener and returns an unsubscribe function (calling it twice is harmless). The same function value cannot be compared in Go, so listeners are identified by the registration, not by the function.
- `Once(event string, fn func(args ...any)) (off func())` registers a listener that is removed just before its first call.
- `Emit(event string, args ...any) bool` calls each listener in registration order and returns `true` if there was at least one. Listeners added or removed during an `Emit` do not affect that same `Emit` (iterate over a snapshot). A listener removed by an earlier listener in the same emit still runs in that emit. Do **not** hold the lock while calling listeners, or a listener that calls `On` would deadlock.
- `ListenerCount(event string) int`.

## Run

```bash
npm run go -- check 03.04
```

Background: [JavaScript version](../../../node/03-node/04-event-emitter/README.md), [Node.js runtime guide](../../../../guides/node-runtime-guide.md).
