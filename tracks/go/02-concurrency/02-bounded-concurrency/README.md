# Bounded concurrency with goroutines

Starting a goroutine per item is cheap, but the thing each goroutine calls (a database, an HTTP API, a file descriptor) is not. Run work with a fixed concurrency limit.

## Your task

```go
func MapLimit[T, R any](items []T, limit int, fn func(T) (R, error)) ([]R, error)
```

- Call `fn` for each item with at most `limit` calls running at the same time.
- Return results **in input order**, whatever order they finish in.
- If any call returns an error, return the first error you observe. Do not start any call for an item that had not started yet. Calls already running are allowed to finish before `MapLimit` returns (no goroutine leaks).
- `limit < 1` returns an error. An empty input returns an empty non-nil slice.
- No data races. The tests run with `-race`.

Hint: start `limit` worker goroutines that read indexes from a channel, and stop feeding the channel after the first error.

## Run

```bash
npm run go -- check 02.02
```

Background: [Node.js async lessons](../../../node/02-async/02-bounded-concurrency/README.md) show the same idea with promises.
