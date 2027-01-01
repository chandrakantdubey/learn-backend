# Closures and safe caching

A Go closure captures variables from the scope where it was created. That makes run-once initialization, memoization and counters short to write. Because handlers run on many goroutines at once, the shared state inside a closure must be protected, or `go test -race` will find a data race.

## Concepts

- A closure returned from a function keeps its own copy of the captured variables. Two closures from two calls do not share state.
- Shared maps need a `sync.Mutex` (or `sync.RWMutex`). Reading and writing a map from two goroutines without a lock can crash the program, not just give wrong answers.
- `sync.Once` runs a function exactly once across goroutines. `sync.OnceValues` (Go 1.21) does the same and returns the result and error.
- A counter shared across goroutines can use `atomic.Int64`.
- Inject the clock so expiry can be tested without sleeping.

## Your task

- `Once[T any](fn func() (T, error)) func() (T, error)` calls `fn` at most once, even when called from many goroutines at the same time, and returns the same value and error every time.
- `Memoize[K comparable, V any](fn func(K) V) (get func(K) V, calls func() int)` caches results per key. `calls()` reports how many times `fn` actually ran. It must be safe for concurrent use. Concurrent calls for a new key may each call `fn` (no single-flight is required), but a cached key never calls `fn` again.
- `TTLCache[K comparable, V any](ttl time.Duration, now func() time.Time, load func(K) (V, error)) func(K) (V, error)` caches successful loads for `ttl`. An entry stored at `t` is stale when `!now().Before(t.Add(ttl))`. Errors are not cached. Safe for concurrent use.
- `IDGenerator(prefix string) func() string` produces `"<prefix>-1"`, `"<prefix>-2"`, and so on. It is safe for concurrent use and never repeats an id.

## Run

```bash
npm run go -- check 01.04
```

Background: [Node.js version](../../../node/01-javascript/04-closures-and-caching/README.md), [`sync`](https://pkg.go.dev/sync), [the race detector](https://go.dev/doc/articles/race_detector).
