"""WebSocket server from raw bytes (RFC 6455): starter. Replace every TODO."""

from __future__ import annotations

import base64
import hashlib
import json
import socket
import socketserver
import struct
import threading
from dataclasses import dataclass
from typing import Callable

GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
DEFAULT_MAX_PAYLOAD = 1024 * 1024
CLOSE_TIMEOUT = 2.0


class ProtocolError(Exception):
    """A violation of the WebSocket protocol. `code` is the close status to send."""

    def __init__(self, message: str, code: int = 1002):
        super().__init__(message)
        self.code = code


@dataclass
class Frame:
    fin: bool
    opcode: int
    payload: bytes


def accept_key(key: str) -> str:
    raise NotImplementedError("TODO: accept_key")


def encode_frame(opcode: int, payload: bytes = b"", *, fin: bool = True, mask_key: bytes | None = None) -> bytes:
    raise NotImplementedError("TODO: encode_frame")


class FrameParser:
    def __init__(self, require_mask: bool = True, max_payload: int = DEFAULT_MAX_PAYLOAD):
        self._buf = bytearray()
        self._require_mask = require_mask
        self._max_payload = max_payload

    def push(self, chunk: bytes) -> list[Frame]:
        raise NotImplementedError("TODO: FrameParser.push")


class Connection:
    """One upgraded WebSocket connection. Assign `on_message` and `on_close` in `on_connection`."""

    def __init__(self, sock: socket.socket, max_payload: int):
        self.on_message: Callable[[str | bytes, bool], None] = lambda data, is_binary: None
        self.on_close: Callable[[int, str], None] = lambda code, reason: None
        self._sock = sock
        self._max_payload = max_payload
        # TODO: add the state you need (lock, closed flags, parser, fragment buffer, close timer).

    def send(self, data: str | bytes) -> None:
        raise NotImplementedError("TODO: Connection.send")

    def ping(self, payload: bytes = b"") -> None:
        raise NotImplementedError("TODO: Connection.ping")

    def close(self, code: int = 1000, reason: str = "") -> None:
        raise NotImplementedError("TODO: Connection.close")

    def run(self) -> None:
        """Read and handle frames until the connection is over. Called by the handler thread."""
        raise NotImplementedError("TODO: Connection.run")


def websocket_handler(*, max_payload: int = DEFAULT_MAX_PAYLOAD, on_connection: Callable[[Connection], None]):
    """Return a `socketserver.StreamRequestHandler` class that speaks WebSocket.

    Use it with `socketserver.ThreadingTCPServer((host, port), websocket_handler(...))`.
    """
    raise NotImplementedError("TODO: websocket_handler")


def chat_handler():
    """Return a handler class for the chat server (see the specification)."""
    raise NotImplementedError("TODO: chat_handler")
