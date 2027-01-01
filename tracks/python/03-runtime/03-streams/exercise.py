class LineTooLong(Exception):
    pass


class LineSplitter:
    def __init__(self, max_length=65536):
        raise NotImplementedError("TODO: __init__")

    def feed(self, chunk):
        raise NotImplementedError("TODO: feed")

    def flush(self):
        raise NotImplementedError("TODO: flush")
