class Lamport:
    def __init__(self):
        self._time = 0

    def tick(self):
        self._time += 1
        return self._time

    send = tick

    def receive(self, remote):
        self._time = max(self._time, remote) + 1
        return self._time

    @property
    def time(self):
        return self._time


class Vector:
    def __init__(self, id):
        self._id = id
        self._v = {}

    def _bump(self):
        self._v[self._id] = self._v.get(self._id, 0) + 1

    def tick(self):
        self._bump()

    def send(self):
        self._bump()
        return dict(self._v)

    def receive(self, remote):
        for k, n in remote.items():
            self._v[k] = max(self._v.get(k, 0), n)
        self._bump()

    def snapshot(self):
        return dict(self._v)


def compare_vectors(a, b):
    less = greater = False
    for k in set(a) | set(b):
        x, y = a.get(k, 0), b.get(k, 0)
        less |= x < y
        greater |= x > y
    if less and greater:
        return "concurrent"
    if less:
        return "before"
    if greater:
        return "after"
    return "equal"
