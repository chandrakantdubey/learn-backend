import time


class TokenBucket:
    def __init__(self, capacity, refill_per_sec, now=time.monotonic):
        raise NotImplementedError("TODO: __init__")

    def allow(self, cost=1):
        raise NotImplementedError("TODO: allow")

    def retry_after(self, cost=1):
        raise NotImplementedError("TODO: retry_after")
