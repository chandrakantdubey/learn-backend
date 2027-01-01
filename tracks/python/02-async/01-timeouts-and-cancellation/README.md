# Timeouts, cancellation and racing with asyncio

Every call that leaves your process needs a deadline, and when the deadline passes the work must be **cancelled**, not just abandoned: an abandoned task keeps holding sockets and memory. In `asyncio`, cancellation is an exception (`CancelledError`) raised at the task's current `await`. Code that catches it must re-raise it.

## Your task

- `async def with_timeout(fn, timeout)`: call `fn()` (an async function with no arguments) and return its result. If it takes longer than `timeout` seconds, cancel it and raise the built-in `TimeoutError`. The cancelled coroutine must have actually finished unwinding (its `finally` blocks ran) before `with_timeout` raises.
- `async def race(fns)`: start every async function in `fns` at the same time. Return the result of the **first one that succeeds**. Cancel all the others and wait for them to finish unwinding. A function that raises is ignored while others are still running. If all fail raise `AllFailed` and put the list of exceptions in its `.errors` attribute (in input order). An empty list raises `AllFailed` with no errors.

Hint: `asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)` in a loop, or `asyncio.timeout()` (Python 3.11+) for the first function.

## Run

```bash
npm run py -- check 02.01
```

Background: [JavaScript version](../../../node/02-async/04-cancellation/README.md), [resilience patterns](../../../../guides/resilience-patterns.md).
