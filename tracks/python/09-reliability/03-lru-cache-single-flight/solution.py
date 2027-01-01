from collections import OrderedDict
import threading
import time


class Cache:
    def __init__(self, max_size, ttl, now=time.monotonic):
        self._max = max_size
        self._ttl = ttl
        self._now = now
        self._data = OrderedDict()  # key -> (value, expires_at)

    def _purge(self):
        t = self._now()
        for key in [k for k, (_, exp) in self._data.items() if t >= exp]:
            del self._data[key]

    def set(self, key, value, ttl=None):
        self._purge()
        if key in self._data:
            del self._data[key]
        elif len(self._data) >= self._max:
            self._data.popitem(last=False)
        self._data[key] = (value, self._now() + (self._ttl if ttl is None else ttl))

    def get(self, key, default=None):
        self._purge()
        if key not in self._data:
            return default
        self._data.move_to_end(key)
        return self._data[key][0]

    def has(self, key):
        self._purge()
        return key in self._data

    def delete(self, key):
        self._purge()
        return self._data.pop(key, None) is not None

    @property
    def size(self):
        self._purge()
        return len(self._data)


class _Call:
    def __init__(self):
        self.done = threading.Event()
        self.result = None
        self.error = None


class SingleFlight:
    def __init__(self):
        self._lock = threading.Lock()
        self._calls = {}

    def do(self, key, fn):
        with self._lock:
            call = self._calls.get(key)
            leader = call is None
            if leader:
                call = self._calls[key] = _Call()
        if leader:
            try:
                call.result = fn()
            except BaseException as error:
                call.error = error
            finally:
                with self._lock:
                    del self._calls[key]
                call.done.set()
        else:
            call.done.wait()
        if call.error is not None:
            raise call.error
        return call.result
