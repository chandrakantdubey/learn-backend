import time


class CircuitOpenError(Exception):
    pass


class CircuitBreaker:
    def __init__(self, threshold, reset_timeout, now=time.monotonic):
        raise NotImplementedError("TODO: __init__")

    def call(self, fn):
        raise NotImplementedError("TODO: call")

    @property
    def state(self):
        raise NotImplementedError("TODO: state")
