class FrameError(Exception):
    pass


def encode_frame(payload):
    raise NotImplementedError("TODO: encode_frame")


class FrameDecoder:
    def __init__(self, max_size=1_048_576):
        raise NotImplementedError("TODO: __init__")

    def feed(self, data):
        raise NotImplementedError("TODO: feed")
