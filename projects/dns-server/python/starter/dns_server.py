"""Authoritative DNS server over UDP, with hand-written message encoding."""

import socket
import struct
import threading
from dataclasses import dataclass, field, replace


class DnsError(Exception):
    """Raised for malformed names and messages."""


TYPES = {"A": 1, "NS": 2, "CNAME": 5, "MX": 15, "TXT": 16, "AAAA": 28, "ANY": 255}
CLASS_IN = 1

MAX_UDP = 512
MAX_HOPS = 8


@dataclass
class Flags:
    qr: int = 0
    opcode: int = 0
    aa: int = 0
    tc: int = 0
    rd: int = 0
    ra: int = 0
    rcode: int = 0


@dataclass
class Question:
    name: str
    type: int
    cls: int = CLASS_IN


@dataclass
class MX:
    preference: int
    exchange: str


@dataclass
class Record:
    """A resource record. `data` depends on `type`:

    A, AAAA, CNAME, NS -> str; MX -> MX; TXT -> list[str]; other -> bytes.
    """

    name: str
    type: int
    ttl: int = 0
    data: object = b""
    cls: int = CLASS_IN


@dataclass
class Message:
    id: int
    flags: Flags = field(default_factory=Flags)
    questions: list = field(default_factory=list)
    answers: list = field(default_factory=list)


@dataclass
class ZoneRecord:
    """A record in the zone. `type` is the name: "A", "MX", ..."""

    name: str
    type: str
    ttl: int
    data: object


def encode_name(name):
    """Encode a dotted name as length-prefixed labels ending in a zero byte."""
    raise NotImplementedError("TODO: encode_name")


def decode_name(buf, offset):
    """Return (name, next). `next` is the offset after the name at its original position."""
    raise NotImplementedError("TODO: decode_name")


def parse_message(buf):
    """Decode a DNS message into a Message. Raise DnsError on malformed input."""
    raise NotImplementedError("TODO: parse_message")


def build_message(msg):
    """Encode a Message into bytes, compressing repeated names."""
    raise NotImplementedError("TODO: build_message")


class DnsServer:
    """A UDP server bound to (host, port). Provided: it calls `handler` for each datagram."""

    def __init__(self, handler, host="127.0.0.1", port=0):
        self._handler = handler
        self._sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        self._sock.bind((host, port))
        self._sock.settimeout(0.05)
        self._stop = threading.Event()
        self._thread = threading.Thread(target=self._serve, daemon=True)
        self._thread.start()

    @property
    def address(self):
        return self._sock.getsockname()

    def _serve(self):
        while not self._stop.is_set():
            try:
                data, peer = self._sock.recvfrom(65535)
            except socket.timeout:
                continue
            except OSError:
                return
            try:
                reply = self._handler(data)
            except Exception:  # a bad packet must never kill the server
                continue
            if reply is not None:
                try:
                    self._sock.sendto(reply, peer)
                except OSError:
                    pass

    def close(self):
        self._stop.set()
        self._thread.join()
        self._sock.close()

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()


def create_dns_server(zone, host="127.0.0.1", port=0):
    """Bind a UDP socket, start answering queries from `zone`, and return a DnsServer.

    Build a handler function (bytes -> bytes | None) and pass it to DnsServer.
    """
    raise NotImplementedError("TODO: create_dns_server")
