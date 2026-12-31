# Bounded concurrency with asyncio

Running 10,000 requests at once exhausts sockets, memory and the dependency you call. Run them with a fixed limit.

## Your task

`async def map_limit(items, fn, limit)`:

- Call `await fn(item)` for each item, never more than `limit` at the same time.
- Return the results **in input order**, regardless of completion order.
- If any call raises, raise that first exception from `map_limit` and cancel the calls still running. Calls that have not started must never start.
- `limit` below 1 raises `ValueError`. An empty list returns `[]`.

Hint: a worker-pool of `limit` tasks pulling from a shared iterator is simpler than a semaphore plus `gather`, and makes "never start" easy. `asyncio.TaskGroup` (Python 3.11+) cancels siblings on failure, but it wraps errors in an `ExceptionGroup`. Catch it and re-raise the first inner exception.

## Run

```bash
npm run py -- check 10
```

Background: [Node.js async lessons](../../../lessons/02-async/02-bounded-concurrency/README.md) show the same idea with promises.
