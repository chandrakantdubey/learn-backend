# Retry with exponential backoff and jitter

Transient failures (timeouts, 503) often succeed on a second try. Retrying immediately makes an overloaded service worse, and retrying in lockstep creates thundering herds. Use exponential backoff with **full jitter**: wait a random time between 0 and an exponentially growing cap.

## Your task

`retry(fn, attempts, base, cap, sleep, rand, retry_on=(Exception,))`

- Call `fn()` up to `attempts` times in total. Return its result on success.
- If `fn` raises an exception that is an instance of `retry_on`, wait and try again. Any other exception propagates immediately without waiting.
- After the last failed attempt, raise the last exception. Do not sleep after the final attempt.
- Delay before retry number `n` (`n = 0` for the first retry) is `rand() * min(cap, base * 2 ** n)`, passed to `sleep(delay)`.
- `sleep` and `rand` are injected: a test passes a recorder and a fixed `rand`, and real code passes `time.sleep` and `random.random`.

## Run

```bash
npm run py -- check 02.03
```

Background: [JavaScript version](../../../node/02-async/03-retry-with-backoff/README.md), [resilience patterns](../../../../guides/resilience-patterns.md).
