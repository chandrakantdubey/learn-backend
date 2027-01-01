import socket
import time


class DeadlineError(Exception):
    """The deadline passed before the operation finished."""


class ClosedError(Exception):
    """The peer closed the connection (EOF). `partial` holds the bytes received before it."""

    def __init__(self, partial=b""):
        super().__init__(f"peer closed the connection after {len(partial)} bytes")
        self.partial = partial


class ResetError(Exception):
    """The peer reset the connection (RST)."""


class LineTooLongError(Exception):
    """A line exceeded max_length before its newline arrived."""


class Deadline:
    """A point in time after which work must stop. Times are in seconds; `clock` is injectable."""

    def __init__(self, seconds, clock=time.monotonic):
        self._clock = clock
        self._at = clock() + seconds

    @property
    def at(self):
        return self._at

    def remaining(self):
        return max(0.0, self._at - self._clock())

    def expired(self):
        return self._at - self._clock() <= 0

    def child(self, seconds):
        """A sub-budget that never outlives this deadline."""
        return Deadline(min(seconds, self.remaining()), self._clock)


def _translate(err):
    if isinstance(err, (ConnectionResetError, BrokenPipeError)):
        return ResetError(str(err))
    return err


class Reader:
    """Wraps a connected socket and buffers what it receives."""

    def __init__(self, sock):
        self.sock = sock
        self._buffer = bytearray()
        self._ended = False
        self._failure = None

    def _take(self, length):
        out = bytes(self._buffer[:length])
        del self._buffer[:length]
        return out

    def _fill(self, deadline, ready):
        while True:
            result = ready()
            if result is not None:
                return result
            if self._failure is not None:
                raise self._failure
            if self._ended:
                raise ClosedError(self._take(len(self._buffer)))
            if deadline.expired():
                raise DeadlineError("deadline exceeded")
            self.sock.settimeout(deadline.remaining())
            try:
                chunk = self.sock.recv(4096)
            except TimeoutError:
                raise DeadlineError("deadline exceeded") from None
            except OSError as err:
                self._failure = _translate(err)
                raise self._failure from None
            if chunk:
                self._buffer += chunk
            else:
                self._ended = True

    def read_exactly(self, n, deadline):
        return self._fill(deadline, lambda: self._take(n) if len(self._buffer) >= n else None)

    def read_line(self, deadline, max_length=1024):
        def ready():
            i = self._buffer.find(b"\n")
            length = len(self._buffer) if i == -1 else i
            if length > max_length:
                raise LineTooLongError(f"line longer than {max_length} bytes")
            if i == -1:
                return None
            line = self._take(i + 1)[:i]
            if line.endswith(b"\r"):
                line = line[:-1]
            return line.decode("utf-8")

        return self._fill(deadline, ready)


def write_all(sock, data, deadline):
    if isinstance(data, str):
        data = data.encode()
    view = memoryview(data)
    if deadline.expired():
        raise DeadlineError("deadline exceeded")
    while view:
        if deadline.expired():
            raise DeadlineError("deadline exceeded")
        sock.settimeout(deadline.remaining())
        try:
            sent = sock.send(view[:65536])
        except TimeoutError:
            raise DeadlineError("deadline exceeded") from None
        except OSError as err:
            raise _translate(err) from None
        view = view[sent:]


def connect_within(host, port, deadline):
    if deadline.expired():
        raise DeadlineError("deadline exceeded")
    try:
        return socket.create_connection((host, port), timeout=deadline.remaining())
    except TimeoutError:
        raise DeadlineError("deadline exceeded") from None


def request(host, port, payload, deadline):
    """Connect, write payload, read one line, close: all within one deadline."""
    if isinstance(payload, str):
        payload = payload.encode()
    sock = connect_within(host, port, deadline)
    try:
        reader = Reader(sock)
        write_all(sock, payload, deadline)
        return reader.read_line(deadline)
    finally:
        sock.close()
