REPLACEMENT = 0xFFFD


class DecodeError(ValueError):
    def __init__(self, offset):
        super().__init__(f"invalid UTF-8 at byte {offset}")
        self.offset = offset


def encode(code_points):
    out = bytearray()
    for cp in code_points:
        if type(cp) is not int or cp < 0 or cp > 0x10FFFF or 0xD800 <= cp <= 0xDFFF:
            raise ValueError(f"not a Unicode scalar value: {cp!r}")
        if cp < 0x80:
            out.append(cp)
        elif cp < 0x800:
            out += bytes((0xC0 | cp >> 6, 0x80 | cp & 0x3F))
        elif cp < 0x10000:
            out += bytes((0xE0 | cp >> 12, 0x80 | cp >> 6 & 0x3F, 0x80 | cp & 0x3F))
        else:
            out += bytes((0xF0 | cp >> 18, 0x80 | cp >> 12 & 0x3F, 0x80 | cp >> 6 & 0x3F, 0x80 | cp & 0x3F))
    return bytes(out)


class Utf8Decoder:
    """The state machine from the WHATWG Encoding Standard.

    The allowed range of the next continuation byte is narrowed after E0, ED,
    F0 and F4, which rejects overlong forms, surrogates and values above
    U+10FFFF.
    """

    def __init__(self, errors="replace"):
        if errors not in ("replace", "strict"):
            raise ValueError(f"unknown errors mode: {errors!r}")
        self._fatal = errors == "strict"
        self._offset = 0  # stream offset of the next byte
        self._start = 0  # stream offset of the first byte of the sequence in progress
        self._reset()

    def _reset(self):
        self._needed = 0
        self._seen = 0
        self._cp = 0
        self._lower = 0x80
        self._upper = 0xBF

    def _fail(self, out, offset):
        self._reset()
        if self._fatal:
            self._offset = 0
            raise DecodeError(offset)
        out.append(REPLACEMENT)

    def write(self, chunk):
        out = []
        i = 0
        while i < len(chunk):
            b = chunk[i]
            if self._needed == 0:
                self._start = self._offset
                if b <= 0x7F:
                    out.append(b)
                elif 0xC2 <= b <= 0xDF:
                    self._needed, self._cp = 1, b & 0x1F
                elif 0xE0 <= b <= 0xEF:
                    if b == 0xE0:
                        self._lower = 0xA0
                    if b == 0xED:
                        self._upper = 0x9F
                    self._needed, self._cp = 2, b & 0x0F
                elif 0xF0 <= b <= 0xF4:
                    if b == 0xF0:
                        self._lower = 0x90
                    if b == 0xF4:
                        self._upper = 0x8F
                    self._needed, self._cp = 3, b & 0x07
                else:
                    self._fail(out, self._start)
            elif not self._lower <= b <= self._upper:
                # End of the maximal subpart: replace it, then read b again.
                self._fail(out, self._start)
                continue
            else:
                self._lower, self._upper = 0x80, 0xBF
                self._cp = self._cp << 6 | b & 0x3F
                self._seen += 1
                if self._seen == self._needed:
                    out.append(self._cp)
                    self._reset()
            i += 1
            self._offset += 1
        return out

    def end(self):
        out = []
        pending = self._needed != 0
        start = self._start
        self._offset = 0
        if pending:
            self._fail(out, start)
        self._reset()
        return out


def decode_code_points(data, errors="replace"):
    decoder = Utf8Decoder(errors)
    return decoder.write(data) + decoder.end()
