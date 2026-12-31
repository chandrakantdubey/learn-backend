import time


class CircuitOpenError(Exception):
    pass


class CircuitBreaker:
    def __init__(self, threshold, reset_timeout, now=time.monotonic):
        self._threshold = threshold
        self._reset = reset_timeout
        self._now = now
        self._failures = 0
        self._opened_at = None
        self._probing = False

    @property
    def state(self):
        if self._opened_at is None:
            return "closed"
        if self._now() - self._opened_at >= self._reset:
            return "half_open"
        return "open"

    def call(self, fn):
        state = self.state
        if state == "open" or (state == "half_open" and self._probing):
            raise CircuitOpenError()
        if state == "half_open":
            self._probing = True
        try:
            result = fn()
        except BaseException:
            if state == "half_open":
                self._probing = False
                self._opened_at = self._now()
            else:
                self._failures += 1
                if self._failures >= self._threshold:
                    self._opened_at = self._now()
            raise
        self._probing = False
        self._failures = 0
        self._opened_at = None
        return result
