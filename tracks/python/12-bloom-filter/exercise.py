def optimal_params(n, p):
    raise NotImplementedError("TODO: optimal_params")


class Bloom:
    def __init__(self, bits, hashes):
        raise NotImplementedError("TODO: __init__")

    def add(self, key):
        raise NotImplementedError("TODO: add")

    def has(self, key):
        raise NotImplementedError("TODO: has")

    @property
    def bits_set(self):
        raise NotImplementedError("TODO: bits_set")
