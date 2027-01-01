import threading


class Tracker:
    def __init__(self):
        self._cond = threading.Condition()
        self._count = 0
        self._draining = False

    def start(self):
        with self._cond:
            if self._draining:
                return False
            self._count += 1
            return True

    def finish(self):
        with self._cond:
            if self._count == 0:
                raise RuntimeError("nothing in flight")
            self._count -= 1
            self._cond.notify_all()

    def shutdown(self, timeout):
        with self._cond:
            self._draining = True
            drained = self._cond.wait_for(lambda: self._count == 0, timeout)
            return "drained" if drained else "timeout"

    @property
    def in_flight(self):
        with self._cond:
            return self._count

    @property
    def draining(self):
        with self._cond:
            return self._draining
