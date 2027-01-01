import hashlib
import math


def optimal_params(n, p):
    m = math.ceil(-n * math.log(p) / math.log(2) ** 2)
    k = math.ceil(m / n * math.log(2))
    return m, k


class Bloom:
    def __init__(self, bits, hashes):
        self._bits = bits
        self._hashes = hashes
        self._array = bytearray((bits + 7) // 8)
        self._set = 0

    def _positions(self, key):
        digest = hashlib.sha1(str(key).encode()).digest()
        h1 = int.from_bytes(digest[0:4], "big")
        h2 = int.from_bytes(digest[4:8], "big")
        return [(h1 + i * h2) % self._bits for i in range(self._hashes)]

    def add(self, key):
        for pos in self._positions(key):
            mask = 1 << (pos & 7)
            if not self._array[pos >> 3] & mask:
                self._array[pos >> 3] |= mask
                self._set += 1

    def has(self, key):
        return all(self._array[pos >> 3] & (1 << (pos & 7)) for pos in self._positions(key))

    @property
    def bits_set(self):
        return self._set
