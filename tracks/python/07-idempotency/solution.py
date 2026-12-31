import threading


class KeyConflict(Exception):
    pass


class IdempotentExecutor:
    def __init__(self):
        self._guard = threading.Lock()
        self._results = {}  # key -> (fingerprint, result)
        self._locks = {}

    def execute(self, key, fingerprint, fn):
        with self._guard:
            lock = self._locks.setdefault(key, threading.Lock())
        with lock:
            stored = self._results.get(key)
            if stored is not None:
                if stored[0] != fingerprint:
                    raise KeyConflict(key)
                return stored[1]
            result = fn()
            self._results[key] = (fingerprint, result)
            return result
