DEFAULT_MAX_FRAME_SIZE = 1024 * 1024


class FrameTooLargeError(ValueError):
    def __init__(self, size, limit, frames=None):
        super().__init__(f"frame of {size} bytes exceeds the limit of {limit}")
        self.size = size
        self.limit = limit
        self.frames = frames if frames is not None else []


class TruncatedFrameError(ValueError):
    def __init__(self, pending):
        super().__init__(f"stream ended inside a frame ({pending} bytes buffered)")
        self.pending = pending


def encode_frame(payload, max_frame_size=DEFAULT_MAX_FRAME_SIZE):
    raise NotImplementedError("TODO: encode_frame")


class FrameDecoder:
    def __init__(self, max_frame_size=DEFAULT_MAX_FRAME_SIZE):
        raise NotImplementedError("TODO: __init__")

    def feed(self, data):
        raise NotImplementedError("TODO: feed")

    def close(self):
        raise NotImplementedError("TODO: close")

    @property
    def pending(self):
        raise NotImplementedError("TODO: pending")


class EchoServer:
    """Returned by start_echo_server. Exposes .host, .port and close()."""

    def close(self):
        raise NotImplementedError("TODO: EchoServer.close")


def start_echo_server(host="127.0.0.1", port=0, max_frame_size=DEFAULT_MAX_FRAME_SIZE):
    raise NotImplementedError("TODO: start_echo_server")


def send_frames(address, payloads, max_frame_size=DEFAULT_MAX_FRAME_SIZE, timeout=5.0):
    raise NotImplementedError("TODO: send_frames")
