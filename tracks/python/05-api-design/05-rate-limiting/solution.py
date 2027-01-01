import time


class TokenBucket:
    def __init__(self, capacity, refill_per_sec, now=time.monotonic):
        self.capacity = capacity
        self.rate = refill_per_sec
        self._now = now
        self._tokens = float(capacity)
        self._last = now()

    def _refill(self):
        t = self._now()
        elapsed = max(0.0, t - self._last)
        self._last = t
        self._tokens = min(self.capacity, self._tokens + elapsed * self.rate)

    def allow(self, cost=1):
        self._refill()
        if cost > self._tokens:
            return False
        self._tokens -= cost
        return True

    def retry_after(self, cost=1):
        self._refill()
        if cost > self.capacity:
            return float("inf")
        if cost <= self._tokens:
            return 0
        return (cost - self._tokens) / self.rate
