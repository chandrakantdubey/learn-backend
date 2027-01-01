# Predicting the event loop

`asyncio` runs one thing at a time on one thread. A coroutine runs until it reaches an `await` that actually has to wait. Only then does the loop switch to another ready task. Knowing exactly when a switch happens explains most async bugs: a "race" in single-threaded code, a task that never ran because nothing was awaited, a callback that fires later than expected.

## Rules you need

- Calling a coroutine function does nothing. The body starts only when it is awaited or wrapped in a task.
- `asyncio.create_task(coro)` schedules the task. It does **not** start running until the current coroutine yields to the loop.
- `await some_coroutine()` runs it **immediately, in the same task**, with no switch, until it reaches a real wait.
- `await asyncio.sleep(0)` yields once: every task that was ready gets one turn first, in the order it became ready.
- `loop.call_soon(cb)` callbacks and newly created tasks share one FIFO ready queue.
- `asyncio.gather(a, b)` wraps each coroutine in a task, in argument order.

*Figure: `create_task` and `call_soon` only queue work. The queued callbacks run in order when the current coroutine reaches an `await` that yields, for example `await asyncio.sleep(0)`. A direct `await coro()` runs inside the same task and does not yield.*

```mermaid
sequenceDiagram
    participant M as main task
    participant L as event loop ready queue
    participant C as child task
    M->>L: create_task(child)
    Note over M: still running: no switch yet
    M->>L: await asyncio.sleep(0), yield
    L->>C: run child until its first real wait
    C->>L: await asyncio.sleep(0), yield
    L->>M: resume main
    M->>C: await task
    C-->>M: child finishes
```

## Your task

`snippets.py` (provided) has four async functions that append to a list `log`. In `exercise.py`, fill `EXPECTED_1` to `EXPECTED_4` with the exact order each one produces. Reason it through first, then run the tests. When a guess is wrong, the diff is the lesson.

## Run

```bash
npm run py -- check 02.05
```

Background: [Node.js version](../../../node/02-async/05-event-loop-order/README.md), [asyncio event loop](https://docs.python.org/3/library/asyncio-eventloop.html).
