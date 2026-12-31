def redact(value):
    raise NotImplementedError("TODO: redact")


class Logger:
    def __init__(self, write, now, level="info", base=None):
        raise NotImplementedError("TODO: __init__")

    def log(self, level, message, /, **fields):
        raise NotImplementedError("TODO: log")

    def child(self, **fields):
        raise NotImplementedError("TODO: child")
