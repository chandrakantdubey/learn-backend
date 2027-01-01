import asyncio
import inspect
import time


class PoolTimeoutError(Exception):
    pass


class PoolClosedError(Exception):
    pass


async def _call(fn, *args):
    """Call fn, awaiting the result if it is a coroutine function."""
    result = fn(*args)
    if inspect.isawaitable(result):
        result = await result
    return result


def _real_timer(fn, seconds):
    handle = asyncio.get_running_loop().call_later(seconds, fn)
    return handle.cancel


class _Waiter:
    def __init__(self, future):
        self.future = future
        self.cancel = lambda: None
        self.settled = False


class Pool:
    def __init__(self, create, destroy=None, validate=None, max_size=10,
                 acquire_timeout=1.0, idle_timeout=30.0, now=time.monotonic, set_timer=None):
        self._create = create
        self._destroy = destroy
        self._validate = validate
        self._max = max_size
        self._acquire_timeout = acquire_timeout
        self._idle_timeout = idle_timeout
        self._now = now
        self._set_timer = set_timer or _real_timer
        self._idle = []  # (conn, since), oldest first
        self._waiters = []  # callers still in line, oldest first
        self._live = set()  # every waiter whose acquire() has not settled yet
        self._out = {}  # id(conn) -> conn, connections lent to callers
        self._drained = []  # futures waiting for size == 0
        self._tasks = set()
        self._size = 0  # idle + lent + being created, validated or destroyed
        self._closed = False

    # -- public API ---------------------------------------------------------

    async def acquire(self):
        if self._closed:
            raise PoolClosedError("pool is closed")
        waiter = _Waiter(asyncio.get_running_loop().create_future())

        def on_timeout():
            def fail():
                if waiter in self._waiters:
                    self._waiters.remove(waiter)
                waiter.future.set_exception(PoolTimeoutError("timed out waiting for a connection"))
            self._settle(waiter, fail)

        waiter.cancel = self._set_timer(on_timeout, self._acquire_timeout)
        self._live.add(waiter)
        self._waiters.append(waiter)
        self._pump()
        try:
            return await waiter.future
        except asyncio.CancelledError:
            # The caller gave up: leave the queue, and pass on a connection that just arrived.
            self._settle(waiter, lambda: None)
            if waiter in self._waiters:
                self._waiters.remove(waiter)
            raise

    def release(self, conn, error=None):
        if self._out.pop(id(conn), None) is None:
            raise ValueError("connection is not checked out")
        if error is not None or self._closed:
            self._spawn(self._retire(conn))
        else:
            self._put_back(conn)

    async def evict_idle(self):
        now = self._now()
        stale = [e for e in self._idle if now - e[1] >= self._idle_timeout]
        self._idle = [e for e in self._idle if now - e[1] < self._idle_timeout]
        await asyncio.gather(*(self._retire(conn) for conn, _ in stale))
        return len(stale)

    async def close(self):
        self._closed = True
        self._waiters.clear()
        for waiter in list(self._live):
            self._settle(waiter, lambda w=waiter: w.future.set_exception(PoolClosedError("pool is closed")))
        idle, self._idle = self._idle, []
        for conn, _ in idle:
            self._spawn(self._retire(conn))
        if self._size > 0:
            future = asyncio.get_running_loop().create_future()
            self._drained.append(future)
            await future

    @property
    def stats(self):
        return {"size": self._size, "idle": len(self._idle), "in_use": len(self._out), "waiting": len(self._waiters)}

    # -- internals ----------------------------------------------------------

    def _spawn(self, coro):
        task = asyncio.get_running_loop().create_task(coro)
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    def _settle(self, waiter, fn):
        """Settle a waiter exactly once. Returns False if it was already settled."""
        if waiter.settled:
            return False
        waiter.settled = True
        self._live.discard(waiter)
        waiter.cancel()
        if not waiter.future.done():
            fn()
        return True

    def _deliver(self, conn, waiter):
        if waiter.settled or waiter.future.done():
            return False

        def hand_over():
            self._out[id(conn)] = conn
            waiter.future.set_result(conn)
        return self._settle(waiter, hand_over)

    def _put_back(self, conn):
        """A connection nobody asked for: give it to the next waiter or park it."""
        if self._closed:
            self._spawn(self._retire(conn))
        elif self._waiters:
            self._deliver(conn, self._waiters.pop(0))
        else:
            self._idle.append((conn, self._now()))

    async def _retire(self, conn):
        """Close a connection. Its slot is freed only after destroy() has finished."""
        try:
            if self._destroy is not None:
                await _call(self._destroy, conn)
        except Exception:
            pass  # a failing destroy must not leak the slot
        self._size -= 1
        self._pump()
        if self._size == 0:
            for future in self._drained:
                if not future.done():
                    future.set_result(None)
            self._drained.clear()

    async def _healthy(self, conn, since):
        if self._now() - since >= self._idle_timeout:
            return False
        if self._validate is None:
            return True
        try:
            return bool(await _call(self._validate, conn))
        except Exception:
            return False

    async def _serve_idle(self, conn, since, waiter):
        if not await self._healthy(conn, since):
            await self._retire(conn)
            if not waiter.settled:
                self._waiters.insert(0, waiter)
                self._pump()
            return
        if not self._deliver(conn, waiter):
            self._put_back(conn)

    async def _serve_new(self, waiter):
        try:
            conn = await _call(self._create)
        except Exception as exc:
            self._size -= 1
            self._settle(waiter, lambda: waiter.future.set_exception(exc))
            self._pump()
            return
        if not self._deliver(conn, waiter):
            self._put_back(conn)

    def _pump(self):
        while self._waiters:
            if self._idle:
                conn, since = self._idle.pop()  # newest first
                self._spawn(self._serve_idle(conn, since, self._waiters.pop(0)))
            elif self._size < self._max:
                self._size += 1
                self._spawn(self._serve_new(self._waiters.pop(0)))
            else:
                break
