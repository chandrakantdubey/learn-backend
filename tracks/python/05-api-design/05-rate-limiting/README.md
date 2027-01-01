# Token bucket rate limiter

A token bucket allows bursts but enforces an average rate. The bucket holds up to `capacity` tokens and refills continuously at `refill_per_sec`. Each request spends tokens. With no tokens left the request is rejected.

## Your task

`TokenBucket(capacity, refill_per_sec, now)` where `now` is a function returning seconds (inject it; never call the real clock in the algorithm). The bucket starts full.

- `allow(cost=1)` returns `True` and spends `cost` tokens, or returns `False` and spends nothing. A cost above `capacity` is never allowed.
- `retry_after(cost=1)` returns the number of seconds until `cost` tokens are available (`0` if they are now). For a cost above `capacity` return `float("inf")`.
- Refill lazily: compute the tokens from the elapsed time on each call. The token count never exceeds `capacity`. Fractional tokens count.

## Run

```bash
npm run py -- check 05.05
```

Background: [JavaScript version](../../../node/05-api-design/05-rate-limiting/README.md), [rate limiter design](../../../../docs/architecture/rate-limiter-service.md).
