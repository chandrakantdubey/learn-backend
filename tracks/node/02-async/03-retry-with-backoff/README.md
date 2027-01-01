# Retries with exponential backoff

Networks fail transiently: a connection reset, a 503 during a deploy. A retry fixes these. A retry loop without a delay, a limit or a filter turns one failing dependency into an outage: every client hammers it in lockstep.

## Concepts

- Retry only errors that can succeed later (timeouts, 502/503/504, 429, connection reset). Never retry 400/401/403/404 or a bug.
- Exponential backoff: wait `base * factor^attempt`, capped at `maxMs`.
- Jitter randomizes the wait so thousands of clients do not retry at the same instant. "Full jitter" picks uniformly in `[0, delay]`.
- Retrying a non-idempotent write can duplicate it (see lesson 05.04).
- Inject `sleep` and `random` so the logic is testable without real waiting.

```text
attempt 0 fails -> wait ~100ms -> attempt 1 fails -> wait ~200ms -> attempt 2 ...
```

## Your task

`retry(fn, options)` calls `fn(attempt)` (attempt starts at 0) and returns its result. Options:

| option | default | meaning |
|---|---|---|
| `retries` | 3 | extra attempts after the first (so up to `retries + 1` calls) |
| `baseMs` | 100 | delay before the first retry |
| `factor` | 2 | multiplier per retry |
| `maxMs` | 10000 | cap on a single delay |
| `jitter` | false | when true, delay = `random() * computedDelay` |
| `shouldRetry` | `() => true` | `(error, attempt) => boolean`; false rethrows immediately |
| `sleep` | real timer | `(ms) => Promise` |
| `random` | `Math.random` | returns `[0,1)` |

After the last attempt fails, rethrow the last error.

## Run

```bash
npm run check -- 02.03
```

## Going deeper

[Node.js runtime guide](../../../../guides/node-runtime-guide.md), [Async work and messaging](../../../../guides/async-work-and-messaging.md).
