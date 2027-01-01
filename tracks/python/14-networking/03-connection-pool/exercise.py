import asyncio
import time


class PoolTimeoutError(Exception):
    pass


class PoolClosedError(Exception):
    pass


def _real_timer(fn, seconds):
    handle = asyncio.get_running_loop().call_later(seconds, fn)
    return handle.cancel


class Pool:
    def __init__(self, create, destroy=None, validate=None, max_size=10,
                 acquire_timeout=1.0, idle_timeout=30.0, now=time.monotonic, set_timer=None):
        raise NotImplementedError("TODO: __init__")

    async def acquire(self):
        raise NotImplementedError("TODO: acquire")

    def release(self, conn, error=None):
        raise NotImplementedError("TODO: release")

    async def evict_idle(self):
        raise NotImplementedError("TODO: evict_idle")

    async def close(self):
        raise NotImplementedError("TODO: close")

    @property
    def stats(self):
        raise NotImplementedError("TODO: stats")
