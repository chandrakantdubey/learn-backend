import re


class FramingError(Exception):
    def __init__(self, code, message=""):
        super().__init__(message or code)
        self.code = code


TOKEN = re.compile(r"^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$")
CHUNK_SIZE_LINE = re.compile(r"^([0-9a-fA-F]+)(?:[ \t]*;.*)?$")
MAX_HEX_DIGITS = 15
OWS = " \t"


def _choose_framing(headers, max_body_size):
    """Returns ("none" | "length" | "chunked", length)."""
    transfer_encoding = []
    content_length = []
    for name, value in headers:
        lower = name.lower()
        if lower == "transfer-encoding":
            transfer_encoding.append(value)
        elif lower == "content-length":
            content_length.append(value)

    if transfer_encoding and content_length:
        raise FramingError("conflicting_framing", "both Transfer-Encoding and Content-Length")

    if transfer_encoding:
        codings = [c.strip().lower() for c in ",".join(transfer_encoding).split(",")]
        if codings != ["chunked"]:
            raise FramingError("unsupported_transfer_encoding")
        return "chunked", 0

    if content_length:
        values = [v.strip(OWS) for v in ",".join(content_length).split(",")]
        for v in values:
            # str.isdigit() accepts non-ASCII digits, so check the alphabet explicitly.
            if not v or any(c not in "0123456789" for c in v):
                raise FramingError("invalid_content_length")
            if int(v) > 2**53 - 1:
                raise FramingError("invalid_content_length")
        if len(set(values)) > 1:
            raise FramingError("conflicting_content_length")
        length = int(values[0])
        if length > max_body_size:
            raise FramingError("body_too_large")
        return "length", length

    return "none", 0


class BodyDecoder:
    def __init__(self, kind, length, max_body_size, max_line_length, max_trailer_bytes):
        self._max_body_size = max_body_size
        self._max_line_length = max_line_length
        self._max_trailer_bytes = max_trailer_bytes
        self._remaining = 0  # data bytes left in the current chunk or Content-Length body
        self._total = 0  # decoded chunked bytes so far
        self._line = bytearray()
        self._crlf_seen = 0
        self._trailer_bytes = 0
        self._trailers = []
        self._error = None
        if kind == "chunked":
            self._state = "size"
        elif kind == "length" and length > 0:
            self._state = "length"
            self._remaining = length
        else:
            self._state = "done"

    @property
    def done(self):
        return self._state == "done"

    @property
    def trailers(self):
        return list(self._trailers)

    def write(self, data):
        if self._error is not None:
            raise self._error
        try:
            return self._consume(bytes(data))
        except FramingError as err:
            self._error = err
            raise

    def end(self):
        if self._state != "done":
            raise FramingError("incomplete_body")

    def _consume(self, buf):
        out = []
        i = 0
        while i < len(buf) and self._state != "done":
            state = self._state
            if state in ("length", "data"):
                n = min(self._remaining, len(buf) - i)
                out.append(buf[i:i + n])
                i += n
                self._remaining -= n
                if self._remaining == 0:
                    self._state = "done" if state == "length" else "data-end"
            elif state == "data-end":
                expected = 13 if self._crlf_seen == 0 else 10
                if buf[i] != expected:
                    raise FramingError("missing_chunk_crlf")
                i += 1
                self._crlf_seen += 1
                if self._crlf_seen == 2:
                    self._crlf_seen = 0
                    self._state = "size"
            else:  # "size" or "trailer": accumulate one line
                byte = buf[i]
                i += 1
                if state == "trailer":
                    self._trailer_bytes += 1
                    if self._trailer_bytes > self._max_trailer_bytes:
                        raise FramingError("trailers_too_large")
                if byte == 10:
                    self._finish_line()
                else:
                    self._line.append(byte)
                    if len(self._line) > self._max_line_length:
                        raise FramingError("line_too_long")
        return b"".join(out), self._state == "done", buf[i:]

    def _finish_line(self):
        line = bytes(self._line)
        self._line = bytearray()
        code = "invalid_chunk_size" if self._state == "size" else "invalid_trailer"
        if not line.endswith(b"\r"):
            raise FramingError(code, "line must end with CRLF")
        text = line[:-1].decode("latin-1")
        if "\r" in text or "\n" in text:
            raise FramingError(code, "stray CR or LF")
        if self._state == "size":
            self._chunk_size(text)
        else:
            self._trailer_line(text)

    def _chunk_size(self, text):
        match = CHUNK_SIZE_LINE.match(text)
        if match is None or len(match.group(1)) > MAX_HEX_DIGITS:
            raise FramingError("invalid_chunk_size")
        size = int(match.group(1), 16)
        if self._total + size > self._max_body_size:
            raise FramingError("body_too_large")
        self._total += size
        if size == 0:
            self._state = "trailer"
        else:
            self._remaining = size
            self._state = "data"

    def _trailer_line(self, text):
        if text == "":
            self._state = "done"
            return
        name, colon, value = text.partition(":")
        if not colon or TOKEN.match(name) is None:
            raise FramingError("invalid_trailer")
        lower = name.lower()
        if lower in ("content-length", "transfer-encoding"):
            raise FramingError("invalid_trailer")
        self._trailers.append((lower, value.strip(OWS)))


def create_body_decoder(headers, max_body_size=1048576, max_line_length=1024, max_trailer_bytes=8192):
    kind, length = _choose_framing(headers, max_body_size)
    return BodyDecoder(kind, length, max_body_size, max_line_length, max_trailer_bytes)
