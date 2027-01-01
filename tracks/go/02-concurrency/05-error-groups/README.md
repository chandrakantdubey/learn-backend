# Error groups: fail fast across goroutines

A request often fans out: load the user, their orders and their settings at the same time. If one call fails, the others are wasted work and should be cancelled, and the caller wants the **first** error, not a silent partial result. `golang.org/x/sync/errgroup` does this. Here you build the core of it with the standard library.

## Concepts

- `context.WithCancelCause` (Go 1.20) returns a context and a `cancel(err)` function. The first cause wins.
- A `sync.WaitGroup` counts running goroutines. `Wait` must not return before every one has finished, even after a failure, so nothing keeps running in the background.
- A `sync.Once` around "record the first error and cancel" makes the first failure win without races.
- Functions you start must watch `ctx.Done()`, otherwise cancelling does nothing.
- An optional limit on concurrency keeps a big fan-out from overwhelming a dependency. A buffered channel used as a semaphore does this.

*Figure: the first function to fail records its error and cancels the shared context. The others see `ctx.Done()` and stop, and `Wait` returns only after every goroutine has finished, with the first error.*

```mermaid
sequenceDiagram
    participant C as Caller
    participant G as Group
    participant U as load user
    participant O as load orders
    C->>G: Go(load user), Go(load orders)
    G->>U: run
    G->>O: run
    O-->>G: error: db timeout
    G->>G: first error wins, cancel(ctx)
    U-->>G: sees ctx.Done(), returns
    C->>G: Wait()
    G-->>C: db timeout (after both returned)
```

## Your task

- `WithContext(ctx context.Context) (*Group, context.Context)` returns a group and a derived context that is cancelled when any function fails or `Wait` returns.
- `(*Group).SetLimit(n int)` limits how many functions run at once (`n <= 0` means no limit). Call it before `Go`.
- `(*Group).Go(fn func() error)` runs `fn` in a goroutine. With a limit, `Go` blocks until a slot is free.
- `(*Group).Wait() error` waits for every started function and returns the first non-nil error (or `nil`). Then it cancels the context.
- The zero `Group` (no context) also works: `Go` and `Wait` behave the same, with no context to cancel.

## Run

```bash
npm run go -- check 02.05
```

Background: [`context`](https://pkg.go.dev/context), [`errgroup`](https://pkg.go.dev/golang.org/x/sync/errgroup), [timeouts and cancellation](../01-timeouts-and-cancellation/README.md).
