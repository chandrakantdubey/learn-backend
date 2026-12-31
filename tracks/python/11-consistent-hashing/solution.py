import bisect
import hashlib


def _hash(text):
    return int.from_bytes(hashlib.sha1(text.encode()).digest()[:4], "big")


class Ring:
    def __init__(self, vnodes=100):
        self._vnodes = vnodes
        self._members = []
        self._points = []  # sorted (position, node)

    def _rebuild(self):
        self._points = sorted((_hash(f"{n}#{i}"), n) for n in self._members for i in range(self._vnodes))

    def add_node(self, name):
        if name not in self._members:
            self._members.append(name)
            self._rebuild()

    def remove_node(self, name):
        if name in self._members:
            self._members.remove(name)
            self._rebuild()

    def _start(self, key):
        i = bisect.bisect_left(self._points, (_hash(str(key)), ""))
        return 0 if i == len(self._points) else i

    def get_node(self, key):
        if not self._points:
            return None
        return self._points[self._start(key)][1]

    def get_nodes(self, key, n):
        if not self._points:
            return []
        out = []
        start = self._start(key)
        for i in range(len(self._points)):
            node = self._points[(start + i) % len(self._points)][1]
            if node not in out:
                out.append(node)
                if len(out) == n:
                    break
        return out

    @property
    def nodes(self):
        return list(self._members)
