def percentile(sorted_values, p):
    raise NotImplementedError("TODO: percentile")


class Histogram:
    def __init__(self, base=1.1):
        raise NotImplementedError("TODO: __init__")

    def record(self, value):
        raise NotImplementedError("TODO: record")

    def percentile(self, p):
        raise NotImplementedError("TODO: percentile")

    def merge(self, other):
        raise NotImplementedError("TODO: merge")

    @property
    def count(self):
        raise NotImplementedError("TODO: count")

    @property
    def buckets(self):
        raise NotImplementedError("TODO: buckets")


def correct_omission(samples, interval):
    raise NotImplementedError("TODO: correct_omission")
