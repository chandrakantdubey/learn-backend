class Store:
    def transaction(self, fn):
        raise NotImplementedError("TODO: transaction")

    def get(self, key, default=None):
        raise NotImplementedError("TODO: get")

    def relay(self, publish):
        raise NotImplementedError("TODO: relay")

    @property
    def pending(self):
        raise NotImplementedError("TODO: pending")


class Inbox:
    def process(self, message_id, handler):
        raise NotImplementedError("TODO: process")
