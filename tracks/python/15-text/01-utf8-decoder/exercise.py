class DecodeError(ValueError):
    def __init__(self, offset):
        super().__init__(f"invalid UTF-8 at byte {offset}")
        self.offset = offset


def encode(code_points):
    """Return the UTF-8 bytes of a list of code points. ValueError for a bad value."""
    raise NotImplementedError("TODO: encode")


class Utf8Decoder:
    """Incremental decoder. errors is "replace" or "strict"."""

    def __init__(self, errors="replace"):
        raise NotImplementedError("TODO: __init__")

    def write(self, chunk):
        raise NotImplementedError("TODO: write")

    def end(self):
        raise NotImplementedError("TODO: end")


def decode_code_points(data, errors="replace"):
    """Decode all of data into a list of code points."""
    raise NotImplementedError("TODO: decode_code_points")
