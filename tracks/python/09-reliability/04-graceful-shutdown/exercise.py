class Tracker:
    def start(self):
        raise NotImplementedError("TODO: start")

    def finish(self):
        raise NotImplementedError("TODO: finish")

    def shutdown(self, timeout):
        raise NotImplementedError("TODO: shutdown")

    @property
    def in_flight(self):
        raise NotImplementedError("TODO: in_flight")

    @property
    def draining(self):
        raise NotImplementedError("TODO: draining")
