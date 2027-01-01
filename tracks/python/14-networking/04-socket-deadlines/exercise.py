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
        raise NotImplementedError("TODO: implement Deadline.__init__")

    @property
    def at(self):
        raise NotImplementedError("TODO: implement Deadline.at")

    def remaining(self):
        raise NotImplementedError("TODO: implement Deadline.remaining")

    def expired(self):
        raise NotImplementedError("TODO: implement Deadline.expired")

    def child(self, seconds):
        raise NotImplementedError("TODO: implement Deadline.child")


class Reader:
    """Wraps a connected socket and buffers what it receives."""

    def __init__(self, sock):
        self.sock = sock

    def read_exactly(self, n, deadline):
        raise NotImplementedError("TODO: implement read_exactly")

    def read_line(self, deadline, max_length=1024):
        raise NotImplementedError("TODO: implement read_line")


def write_all(sock, data, deadline):
    raise NotImplementedError("TODO: implement write_all")


def connect_within(host, port, deadline):
    raise NotImplementedError("TODO: implement connect_within")


def request(host, port, payload, deadline):
    """Connect, write payload, read one line, close: all within one deadline."""
    raise NotImplementedError("TODO: implement request")
