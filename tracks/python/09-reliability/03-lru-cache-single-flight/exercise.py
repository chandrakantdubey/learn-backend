import time


class Cache:
    def __init__(self, max_size, ttl, now=time.monotonic):
        raise NotImplementedError("TODO: __init__")

    def set(self, key, value, ttl=None):
        raise NotImplementedError("TODO: set")

    def get(self, key, default=None):
        raise NotImplementedError("TODO: get")

    def has(self, key):
        raise NotImplementedError("TODO: has")

    def delete(self, key):
        raise NotImplementedError("TODO: delete")

    @property
    def size(self):
        raise NotImplementedError("TODO: size")


class SingleFlight:
    def do(self, key, fn):
        raise NotImplementedError("TODO: do")
