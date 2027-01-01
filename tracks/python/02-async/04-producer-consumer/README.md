# Producer and consumer with a bounded queue

A worker pool that reads from an unbounded queue will accept work faster than it can finish it, and memory grows until the process dies. A **bounded** queue applies **backpressure**: when it is full, the producer waits. `asyncio.Queue(maxsize=n)` does this with `await queue.put(item)`.

## Concepts

- One producer task reads the source and puts items on the queue. `workers` consumer tasks take items, process them, and call `queue.task_done()`.
- `await queue.join()` waits until every item that was put has been marked done.
- A failing item must not kill its worker. Record the error and keep going, or one bad input stops the pipeline.
- Stop the workers when the work is done: cancel them, or send one sentinel per worker. Never leave tasks running after the function returns.

## Your task

`async def run_pipeline(source, handle, workers=3, maxsize=10)`:

- `source` is an async iterable. `handle(item)` is an async function.
- Items are numbered by their position in `source`, starting at 0.
- Return `{"results": [...], "errors": [...]}`. `results` holds `handle(item)` for each successful item, **in input order**. `errors` holds `{"index": i, "error": str(exception)}` for each failed item, in input order.
- At most `workers` calls to `handle` run at the same time, and the queue never holds more than `maxsize` items (the producer waits).
- When the function returns, no task it started is still running.
- `workers < 1` or `maxsize < 1` raises `ValueError`.

## Run

```bash
npm run py -- check 02.04
```

Background: [`asyncio.Queue`](https://docs.python.org/3/library/asyncio-queue.html), [async work and messaging](../../../../guides/async-work-and-messaging.md).
