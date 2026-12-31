def cosine_similarity(a, b):
    raise NotImplementedError("TODO: cosine_similarity")


class VectorIndex:
    def __init__(self, dimensions):
        raise NotImplementedError("TODO: __init__")

    def add(self, id, vector, metadata=None):
        raise NotImplementedError("TODO: add")

    def remove(self, id):
        raise NotImplementedError("TODO: remove")

    def search(self, query, k, filter=None):
        raise NotImplementedError("TODO: search")

    @property
    def size(self):
        raise NotImplementedError("TODO: size")
