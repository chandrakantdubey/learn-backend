"""Redis-compatible server: RESP2 parser, encoders, a keyspace and a TCP server."""

import threading
import time

MAX_BULK = 512 * 1024 * 1024
MAX_ARRAY = 1_048_576
MAX_INLINE = 64 * 1024

WRONGTYPE = b"-WRONGTYPE Operation against a key holding the wrong kind of value\r\n"
NOT_INT = b"-ERR value is not an integer or out of range\r\n"
SYNTAX = b"-ERR syntax error\r\n"


class ProtocolError(Exception):
    """Malformed RESP input. The message starts with "Protocol error"."""

    def __init__(self, message):
        super().__init__(f"Protocol error: {message}")


class RespParser:
    """Incremental parser. push() returns the commands completed by the new bytes.

    Each command is a list of str. Keep incomplete input buffered.
    Raise ProtocolError for malformed input.
    """

    def __init__(self):
        self._buf = b""

    def push(self, chunk):
        raise NotImplementedError("TODO: RespParser.push")


def simple(text):
    """+text CRLF, as bytes."""
    raise NotImplementedError("TODO: simple")


def error(text):
    """-text CRLF, as bytes."""
    raise NotImplementedError("TODO: error")


def integer(n):
    """:n CRLF, as bytes."""
    raise NotImplementedError("TODO: integer")


def bulk(text):
    """A bulk string (length counts UTF-8 bytes), or the nil bulk for None."""
    raise NotImplementedError("TODO: bulk")


def array(items):
    """`items` are already-encoded replies (bytes); None becomes a nil bulk."""
    raise NotImplementedError("TODO: array")


class _Entry:
    """One key: type is "string", "list" or "hash"; expires_at is ms or None."""

    __slots__ = ("type", "value", "expires_at")

    def __init__(self, type, value, expires_at=None):
        self.type = type
        self.value = value
        self.expires_at = expires_at


def _default_now():
    return int(time.time() * 1000)


class Store:
    """The keyspace. `now` returns the current time in milliseconds."""

    def __init__(self, now=None):
        self._now = now or _default_now
        self._data = {}  # key -> _Entry
        self._lock = threading.Lock()  # connections run on different threads

    def execute(self, args):
        """Run one command (a list of strings) and return the encoded reply (bytes)."""
        raise NotImplementedError("TODO: Store.execute")


def create_server(host="127.0.0.1", port=0, now=None):
    """Return a bound socketserver.ThreadingTCPServer (daemon_threads=True).

    The caller runs serve_forever() and shutdown(). Give it a `store` attribute.
    """
    raise NotImplementedError("TODO: create_server")
