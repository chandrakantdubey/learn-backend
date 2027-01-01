class FrameError(Exception):
    pass


def encode_frame(payload):
    return len(payload).to_bytes(4, "big") + bytes(payload)


class FrameDecoder:
    def __init__(self, max_size=1_048_576):
        self._max = max_size
        self._buf = bytearray()

    def feed(self, data):
        self._buf += data
        frames = []
        while len(self._buf) >= 4:
            size = int.from_bytes(self._buf[:4], "big")
            if size > self._max:
                raise FrameError(f"frame of {size} bytes exceeds {self._max}")
            if len(self._buf) < 4 + size:
                break
            frames.append(bytes(self._buf[4 : 4 + size]))
            del self._buf[: 4 + size]
        return frames
