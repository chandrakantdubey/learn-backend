class GCounter:
    def __init__(self, id):
        self.id = id
        self._counts = {}

    def increment(self, n=1):
        if n < 0:
            raise ValueError("a G-Counter only grows")
        self._counts[self.id] = self._counts.get(self.id, 0) + n

    @property
    def value(self):
        return sum(self._counts.values())

    @property
    def state(self):
        return dict(self._counts)

    def merge(self, other):
        for replica, count in other.state.items():
            self._counts[replica] = max(self._counts.get(replica, 0), count)


class PNCounter:
    def __init__(self, id):
        self.pos = GCounter(id)
        self.neg = GCounter(id)

    def increment(self, n=1):
        self.pos.increment(n)

    def decrement(self, n=1):
        self.neg.increment(n)

    @property
    def value(self):
        return self.pos.value - self.neg.value

    def merge(self, other):
        self.pos.merge(other.pos)
        self.neg.merge(other.neg)


class LWWRegister:
    def __init__(self, id, now):
        self.id = id
        self._now = now
        self.entry = (float("-inf"), "", None)  # (timestamp, replica, value)

    def set(self, value):
        self.entry = (self._now(), self.id, value)

    @property
    def value(self):
        return self.entry[2]

    def merge(self, other):
        if other.entry[:2] > self.entry[:2]:
            self.entry = other.entry


class ORSet:
    def __init__(self, id):
        self.id = id
        self._counter = 0
        self.adds = {}
        self.removed = set()

    def add(self, item):
        self._counter += 1
        self.adds.setdefault(item, set()).add(f"{self.id}:{self._counter}")

    def remove(self, item):
        self.removed |= self.adds.get(item, set())

    def has(self, item):
        return bool(self.adds.get(item, set()) - self.removed)

    @property
    def values(self):
        return {item for item in self.adds if self.has(item)}

    def merge(self, other):
        for item, tags in other.adds.items():
            self.adds.setdefault(item, set()).update(tags)
        self.removed |= other.removed
