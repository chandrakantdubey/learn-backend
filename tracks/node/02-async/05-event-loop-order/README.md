# Predict the event loop

You will write down the order in which a snippet logs, then the test runs the real snippet and compares. If your prediction is wrong the diff shows the real order.

## Concepts

Node runs the main script to completion, then drains queues in this order after every macrotask callback:

1. `process.nextTick` queue.
2. Promise microtasks (`.then`, `await` continuations, `queueMicrotask`).
3. Then the event loop moves on: timers phase (`setTimeout`/`setInterval` whose time is up), poll (I/O callbacks), check (`setImmediate`), close callbacks.

Inside an I/O callback, `setImmediate` always runs before a `setTimeout(0)`. From the main module the two orders are not guaranteed, so the exercises avoid depending on that.

Rules of thumb:

- `await x` suspends the function; the code after it is queued as a microtask.
- An `async` function runs synchronously until its first `await`.
- A long synchronous loop blocks every queue, including timers: a 10ms timer fires after the loop, not during it.

*Figure: after the current synchronous code, Node.js drains `process.nextTick` callbacks, then promise microtasks, then moves to the next event loop phase (timers, I/O callbacks, `setImmediate`).*

```mermaid
flowchart TD
    S["synchronous code runs to the end"] --> N["process.nextTick queue"]
    N --> P["promise microtasks<br>(then, await continuations)"]
    P --> T["timers phase<br>setTimeout, setInterval"]
    T --> IO["poll phase<br>I/O callbacks"]
    IO --> CH["check phase<br>setImmediate"]
    CH --> N2["after every callback:<br>nextTick, then microtasks again"]
    N2 --> T
```

## Your task

`snippets.mjs` (provided) exports four functions that log into an array. In `exercise.mjs`, fill each `expected*` array with the exact log order. Read `snippets.mjs`, reason it through, then run the test. The failing diff after a wrong guess is the lesson.

## Run

```bash
npm run check -- 02.05
```

## Going deeper

[Node.js runtime guide](../../../../guides/node-runtime-guide.md) covers the phases in detail.
