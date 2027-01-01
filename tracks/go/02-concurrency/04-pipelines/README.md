# Channel pipelines without leaks

A pipeline is a series of stages connected by channels: one goroutine produces values, several transform them, one collects. Channels make this short to write and easy to get subtly wrong: a stage that blocks forever on a send nobody will receive is a **goroutine leak**, and leaked goroutines pile up for the life of the process.

## Concepts

- The stage that **sends** on a channel is the one that **closes** it, when it has nothing more to send. Receivers use `for v := range ch`.
- Every blocking send must also watch for cancellation: `select { case out <- v: case <-ctx.Done(): return }`. Otherwise a consumer that stops early leaves the producer stuck.
- Fan-out: start `n` goroutines reading the same input channel. Fan-in: a `sync.WaitGroup` tracks them, and one extra goroutine closes the output after `wg.Wait()`.
- Order is not preserved by fan-out. If order matters, carry the index with each value.

## Your task

- `Generate[T any](ctx context.Context, items []T) <-chan T` sends each item, then closes the channel. It stops early and closes when `ctx` is cancelled.
- `ParallelMap[T, U any](ctx context.Context, in <-chan T, workers int, f func(T) U) <-chan U` starts `workers` goroutines (at least 1) that apply `f` to values from `in` and send results. The output channel is closed once every worker is done. Workers stop when `in` is closed or `ctx` is cancelled, including while blocked on a send.
- `Collect[T any](ctx context.Context, in <-chan T) []T` reads until `in` is closed or `ctx` is cancelled and returns what it got (non-nil).
- After `ctx` is cancelled, every goroutine these functions started exits. The tests count goroutines.

## Run

```bash
npm run go -- check 02.04
```

Background: [Go Concurrency Patterns: Pipelines and cancellation](https://go.dev/blog/pipelines), [bounded concurrency lesson](../02-bounded-concurrency/README.md).
