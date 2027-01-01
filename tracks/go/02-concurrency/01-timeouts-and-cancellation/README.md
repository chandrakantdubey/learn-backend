# Timeouts, cancellation and racing with `context`

Every call that leaves your process needs a deadline, and when the deadline passes the work must be **cancelled**. Go passes a `context.Context` down the call chain. Work that respects it stops early when `ctx.Done()` closes. Work that ignores it keeps running in the background, so a caller must never wait on it forever.

## Your task

```go
func WithTimeout(ctx context.Context, d time.Duration, fn func(ctx context.Context) (any, error)) (any, error)
func Race(ctx context.Context, fns []func(ctx context.Context) (any, error)) (any, error)
```

- `WithTimeout` runs `fn` with a context that expires after `d` (derived from `ctx`). It returns `fn`'s result if it finishes first. If the context ends first (deadline or parent cancelled) it returns `nil` and `ctx.Err()` (`context.DeadlineExceeded` or `context.Canceled`) **immediately**, even when `fn` ignores its context. `fn` must run in its own goroutine so you can stop waiting. Always `defer cancel()` the derived context. No goroutine may block forever when `fn` finishes late (use a buffered result channel).
- `Race` starts every function at once, each with a context that is cancelled when `Race` returns. It returns the result of the **first one that succeeds** (`err == nil`). Failures are ignored while others are still running. When all fail it returns `nil` and `*AllFailedError` whose `Errors` holds the errors in input order (an empty slice of functions also gives an `AllFailedError`). If `ctx` ends first, return `ctx.Err()`.
- Every function started by `Race` must be given the chance to stop: cancel the shared context on return, but do not wait for stragglers.

## Run

```bash
npm run go -- check 02.01
```

Background: [JavaScript version](../../../node/02-async/04-cancellation/README.md), [resilience patterns](../../../../guides/resilience-patterns.md).
