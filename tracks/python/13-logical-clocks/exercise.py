class Lamport:
    def tick(self):
        raise NotImplementedError("TODO: tick")

    def send(self):
        raise NotImplementedError("TODO: send")

    def receive(self, remote):
        raise NotImplementedError("TODO: receive")

    @property
    def time(self):
        raise NotImplementedError("TODO: time")


class Vector:
    def __init__(self, id):
        raise NotImplementedError("TODO: __init__")

    def tick(self):
        raise NotImplementedError("TODO: tick")

    def send(self):
        raise NotImplementedError("TODO: send")

    def receive(self, remote):
        raise NotImplementedError("TODO: receive")

    def snapshot(self):
        raise NotImplementedError("TODO: snapshot")


def compare_vectors(a, b):
    raise NotImplementedError("TODO: compare_vectors")
