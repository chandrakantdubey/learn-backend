# Token bucket rate limiter

A token bucket allows bursts but enforces an average rate. The bucket holds up to `capacity` tokens and refills continuously at `refillPerSec`. Each request spends tokens. With none left the request is rejected.

## Your task

`NewTokenBucket(capacity, refillPerSec float64, now func() float64) *TokenBucket`, where `now` returns seconds (inject it; never call the real clock in the algorithm). The bucket starts full.

- `Allow(cost float64) bool` spends `cost` tokens and returns true, or returns false and spends nothing. A cost above `capacity` is never allowed.
- `RetryAfter(cost float64) float64` returns the seconds until `cost` tokens are available (`0` if they are now, `math.Inf(1)` if `cost` exceeds `capacity`).
- Refill lazily from the elapsed time on each call. Tokens never exceed `capacity`. Fractions count.

## Run

```bash
npm run go -- check 05.05
```

Background: [rate limiting in JavaScript](../../../node/05-api-design/05-rate-limiting/README.md), [rate limiter design](../../../../docs/architecture/rate-limiter-service.md).
