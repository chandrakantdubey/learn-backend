class EventEmitter:
    def on(self, event, fn):
        raise NotImplementedError("TODO: on")

    def once(self, event, fn):
        raise NotImplementedError("TODO: once")

    def off(self, event, fn):
        raise NotImplementedError("TODO: off")

    def emit(self, event, *args):
        raise NotImplementedError("TODO: emit")

    def listener_count(self, event):
        raise NotImplementedError("TODO: listener_count")
