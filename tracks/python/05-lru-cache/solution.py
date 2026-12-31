import time
from collections import OrderedDict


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
