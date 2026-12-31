import math


def percentile(sorted_values, p):
    if not sorted_values:
        return None
    rank = max(1, math.ceil(p / 100 * len(sorted_values)))
    return sorted_values[min(rank, len(sorted_values)) - 1]


class Histogram:
    def __init__(self, base=1.1):
        self._base = base
        self._counts = {}
        self._total = 0

    def record(self, value):
        index = max(0, math.ceil(math.log(value) / math.log(self._base)))
        self._counts[index] = self._counts.get(index, 0) + 1
        self._total += 1

    def percentile(self, p):
        if self._total == 0:
            return None
        rank = max(1, math.ceil(p / 100 * self._total))
        seen = 0
        for index in sorted(self._counts):
            seen += self._counts[index]
            if seen >= rank:
                return self._base ** index

    def merge(self, other):
        for index, n in other.buckets.items():
            self._counts[index] = self._counts.get(index, 0) + n
            self._total += n

    @property
    def count(self):
        return self._total

    @property
    def buckets(self):
        return dict(self._counts)


def correct_omission(samples, interval):
    out = []
    for s in samples:
        out.append(s)
        if s > interval:
            v = s - interval
            while v >= interval:
                out.append(v)
                v -= interval
    return out
