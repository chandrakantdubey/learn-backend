# Retry with exponential backoff and jitter

Transient failures (timeouts, 503) often succeed on a second try. Retrying immediately makes an overloaded service worse, and retrying in lockstep creates thundering herds. Use exponential backoff with **full jitter**: wait a random time between 0 and an exponentially growing cap.

## Your task

```go
func Retry(fn func() error, attempts int, base, max time.Duration,
	sleep func(time.Duration), rnd func() float64, retryable func(error) bool) error
```

- Call `fn` up to `attempts` times in total. Return `nil` on success.
- If `fn` returns an error and `retryable(err)` is true, wait and try again. A non-retryable error is returned at once, without waiting.
- After the last failed attempt return the last error. Do not sleep after the final attempt.
- The delay before retry number `n` (`n = 0` for the first retry) is `rnd() * min(max, base * 2^n)`, passed to `sleep`.
- `sleep` and `rnd` are injected: tests pass a recorder and a fixed `rnd`, real code passes `time.Sleep` and `rand.Float64`.

## Run

```bash
npm run go -- check 02.03
```

Background: [retry in JavaScript](../../../node/02-async/03-retry-with-backoff/README.md), [resilience patterns](../../../../guides/resilience-patterns.md).
