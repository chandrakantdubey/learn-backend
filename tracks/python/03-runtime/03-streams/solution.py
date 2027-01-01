class LineTooLong(Exception):
    pass


class LineSplitter:
    def __init__(self, max_length=65536):
        self._max = max_length
        self._buf = bytearray()

    def feed(self, chunk):
        self._buf += chunk
        lines = []
        while True:
            end = self._buf.find(b"\n")
            if end < 0:
                break
            raw = bytes(self._buf[:end])
            del self._buf[: end + 1]
            if raw.endswith(b"\r"):
                raw = raw[:-1]
            lines.append(raw.decode("utf-8", errors="replace"))
        if len(self._buf) > self._max:
            raise LineTooLong(f"line exceeds {self._max} bytes")
        return lines

    def flush(self):
        if not self._buf:
            return None
        rest = bytes(self._buf).decode("utf-8", errors="replace")
        self._buf.clear()
        return rest
