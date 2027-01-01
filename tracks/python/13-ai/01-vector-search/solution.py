import math


def cosine_similarity(a, b):
    if len(a) != len(b):
        raise ValueError("vectors must have the same length")
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0 or nb == 0:
        return 0.0
    return dot / (na * nb)


class VectorIndex:
    def __init__(self, dimensions):
        self._dimensions = dimensions
        self._rows = {}

    def add(self, id, vector, metadata=None):
        if len(vector) != self._dimensions:
            raise ValueError(f"expected {self._dimensions} dimensions")
        self._rows[id] = (list(vector), metadata if metadata is not None else {})

    def remove(self, id):
        return self._rows.pop(id, None) is not None

    def search(self, query, k, filter=None):
        if len(query) != self._dimensions:
            raise ValueError(f"expected {self._dimensions} dimensions")
        if k < 1:
            return []
        hits = [
            {"id": id, "score": cosine_similarity(query, vector), "metadata": metadata}
            for id, (vector, metadata) in self._rows.items()
            if filter is None or filter(metadata)
        ]
        hits.sort(key=lambda h: (-h["score"], str(h["id"])))
        return hits[:k]

    @property
    def size(self):
        return len(self._rows)
