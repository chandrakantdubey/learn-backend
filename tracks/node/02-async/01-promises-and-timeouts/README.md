# Promises and timeouts

Every network call can hang. A request without a deadline holds a socket, a database connection and memory until the other side answers, which might be never.

## Concepts

- A promise settles once. `then` callbacks run as microtasks, after the current synchronous code.
- `Promise.race([work, timer])` settles with whichever finishes first. It does not cancel `work`; it only stops waiting. Real cancellation is lesson 02.04.
- The timer must be cleared when `work` wins, or the process stays alive until it fires.
- Callback APIs (`(err, result) => ...`) are converted with a wrapper that resolves or rejects exactly once.

```js
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
await wait(50);
```

## Your task

- `delay(ms, value)` resolves with `value` after `ms` milliseconds.
- `TimeoutError` extends `Error`, `name === 'TimeoutError'`.
- `timeout(promise, ms)` resolves/rejects like `promise` if it settles within `ms`, otherwise rejects with `TimeoutError`. The timer is cleared as soon as `promise` settles.
- `promisify(fn)` turns a Node-style callback function `fn(...args, cb)` into one returning a promise. Pass through `this`.

## Run

```bash
npm run check -- 02.01
```

## Going deeper

[Node.js runtime guide](../../../../guides/node-runtime-guide.md), [Async work and messaging](../../../../guides/async-work-and-messaging.md).
