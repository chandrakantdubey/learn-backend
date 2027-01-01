# Bounded concurrency

`await` inside a `for` loop runs work one item at a time. `Promise.all(items.map(fn))` starts everything at once. Both are wrong for a list of 10,000 URLs or rows: the first is slow, the second opens 10,000 sockets and gets you rate-limited or out-of-memory.

## Concepts

- Sequential: total time = sum. Unbounded parallel: total time = max, but resource use = N.
- A bounded pool of `limit` workers pulling from a shared index keeps `limit` operations in flight.
- Results must be returned in input order, regardless of completion order.
- On the first error, stop starting new work; callers decide whether to continue (`allSettled`) or abort.

```js
// N workers sharing one cursor
let next = 0;
const worker = async () => { while (next < items.length) { const i = next++; /* ... */ } };
await Promise.all(Array.from({ length: limit }, worker));
```

## Your task

- `mapSeries(items, fn)` runs `fn(item, index)` one at a time, returns results in order.
- `mapLimit(items, limit, fn)` runs at most `limit` calls concurrently, returns results in input order. On the first rejection it rejects and starts no further calls. `limit` below 1 throws `RangeError`.
- `settle(items, limit, fn)` like `mapLimit` but never rejects: resolves to an array of `{ status: 'fulfilled', value }` or `{ status: 'rejected', reason }` in input order.

## Run

```bash
npm run check -- 02.02
```

## Going deeper

[Node.js runtime guide](../../../../guides/node-runtime-guide.md), [Async work and messaging](../../../../guides/async-work-and-messaging.md).
