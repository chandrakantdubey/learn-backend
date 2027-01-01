"""WebSocket server from raw bytes (RFC 6455): reference solution."""

from __future__ import annotations

import base64
import binascii
import hashlib
import http.client
import json
import re
import socket
import socketserver
import struct
import threading
from dataclasses import dataclass
from typing import Callable

GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
DEFAULT_MAX_PAYLOAD = 1024 * 1024
CLOSE_TIMEOUT = 2.0
OPCODES = {0x0, 0x1, 0x2, 0x8, 0x9, 0xA}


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
    digest = hashlib.sha1((key + GUID).encode("ascii")).digest()
    return base64.b64encode(digest).decode("ascii")


def encode_frame(opcode: int, payload: bytes = b"", *, fin: bool = True, mask_key: bytes | None = None) -> bytes:
    length = len(payload)
    mask_bit = 0x80 if mask_key else 0
    first = (0x80 if fin else 0) | opcode
    if length < 126:
        header = bytes([first, mask_bit | length])
    elif length <= 0xFFFF:
        header = bytes([first, mask_bit | 126]) + struct.pack(">H", length)
    else:
        header = bytes([first, mask_bit | 127]) + struct.pack(">Q", length)
    if not mask_key:
        return header + bytes(payload)
    masked = bytes(b ^ mask_key[i % 4] for i, b in enumerate(payload))
    return header + bytes(mask_key) + masked


class FrameParser:
    def __init__(self, require_mask: bool = True, max_payload: int = DEFAULT_MAX_PAYLOAD):
        self._buf = bytearray()
        self._require_mask = require_mask
        self._max_payload = max_payload

    def push(self, chunk: bytes) -> list[Frame]:
        self._buf += chunk
        frames: list[Frame] = []
        while True:
            b = self._buf
            if len(b) < 2:
                break
            if b[0] & 0x70:
                raise ProtocolError("RSV bits must be 0")
            fin = bool(b[0] & 0x80)
            opcode = b[0] & 0x0F
            if opcode not in OPCODES:
                raise ProtocolError(f"unknown opcode {opcode}")
            masked = bool(b[1] & 0x80)
            if self._require_mask and not masked:
                raise ProtocolError("client frames must be masked")
            length = b[1] & 0x7F
            offset = 2
            if length == 126:
                if len(b) < 4:
                    break
                length = struct.unpack_from(">H", b, 2)[0]
                offset = 4
            elif length == 127:
                if len(b) < 10:
                    break
                length = struct.unpack_from(">Q", b, 2)[0]
                if length >> 63:
                    raise ProtocolError("64-bit length has top bit set")
                offset = 10
            if opcode >= 0x8 and (not fin or length > 125):
                raise ProtocolError("invalid control frame")
            if length > self._max_payload:
                raise ProtocolError("message too big", 1009)
            start = offset + (4 if masked else 0)
            total = start + length
            if len(b) < total:
                break
            payload = bytes(b[start:total])
            if masked:
                key = b[offset : offset + 4]
                payload = bytes(x ^ key[i % 4] for i, x in enumerate(payload))
            frames.append(Frame(fin, opcode, payload))
            del b[:total]
        return frames


class Connection:
    """One upgraded WebSocket connection. Assign `on_message` and `on_close` in `on_connection`."""

    def __init__(self, sock: socket.socket, max_payload: int):
        self.on_message: Callable[[str | bytes, bool], None] = lambda data, is_binary: None
        self.on_close: Callable[[int, str], None] = lambda code, reason: None
        self._sock = sock
        self._lock = threading.RLock()
        self._closed = False
        self._close_sent = False
        self._timer: threading.Timer | None = None
        self._parser = FrameParser(require_mask=True, max_payload=max_payload)
        self._max_payload = max_payload
        self._fragments: list[bytes] = []
        self._fragment_opcode = 0
        self._fragment_bytes = 0

    # ---- public API ----

    def send(self, data: str | bytes) -> None:
        if isinstance(data, str):
            self._write(encode_frame(0x1, data.encode("utf-8")))
        else:
            self._write(encode_frame(0x2, bytes(data)))

    def ping(self, payload: bytes = b"") -> None:
        self._write(encode_frame(0x9, payload))

    def close(self, code: int = 1000, reason: str = "") -> None:
        with self._lock:
            if self._close_sent or self._closed:
                return
            self._close_sent = True
            self._write(encode_frame(0x8, struct.pack(">H", code) + reason.encode("utf-8")))
            self._timer = threading.Timer(CLOSE_TIMEOUT, self._force)
            self._timer.daemon = True
            self._timer.start()

    # ---- internals ----

    def _write(self, data: bytes) -> None:
        with self._lock:
            if self._closed:
                return
            try:
                self._sock.sendall(data)
            except OSError:
                pass

    def _force(self) -> None:
        try:
            self._sock.shutdown(socket.SHUT_RDWR)
        except OSError:
            pass

    def _finish(self, code: int, reason: str) -> None:
        with self._lock:
            if self._closed:
                return
            self._closed = True
            if self._timer:
                self._timer.cancel()
        self.on_close(code, reason)

    def run(self) -> None:
        """Read until the connection is over. Called by the handler thread."""
        try:
            while not self._closed:
                try:
                    chunk = self._sock.recv(65536)
                except OSError:
                    chunk = b""
                if not chunk:
                    self._finish(1006, "")
                    break
                self._on_data(chunk)
        finally:
            self._linger()

    def _linger(self) -> None:
        # Send FIN after our close frame and let the peer read it before the socket is closed,
        # otherwise unread input would turn the close into a reset and lose the frame.
        try:
            self._sock.shutdown(socket.SHUT_WR)
            self._sock.settimeout(0.5)
            while self._sock.recv(65536):
                pass
        except OSError:
            pass

    def _on_data(self, chunk: bytes) -> None:
        try:
            frames = self._parser.push(chunk)
        except ProtocolError as err:
            self._fail(err.code, str(err))
            return
        for frame in frames:
            if self._closed:
                return
            self._on_frame(frame)

    def _fail(self, code: int, reason: str) -> None:
        self.close(code, reason)
        self._finish(code, reason)

    def _on_frame(self, frame: Frame) -> None:
        op = frame.opcode
        if op == 0x8:
            code = struct.unpack(">H", frame.payload[:2])[0] if len(frame.payload) >= 2 else 1005
            reason = frame.payload[2:].decode("utf-8", errors="replace")
            with self._lock:
                send_echo = not self._close_sent
                self._close_sent = True
            if send_echo:
                self._write(encode_frame(0x8, frame.payload[:2]))
            self._finish(code, reason)
            return
        if op == 0x9:
            self._write(encode_frame(0xA, frame.payload))
            return
        if op == 0xA:
            return
        if op == 0x0:
            if self._fragment_opcode == 0:
                return self._fail(1002, "unexpected continuation")
        else:
            if self._fragment_opcode != 0:
                return self._fail(1002, "expected continuation")
            self._fragment_opcode = op
        self._fragment_bytes += len(frame.payload)
        if self._fragment_bytes > self._max_payload:
            return self._fail(1009, "message too big")
        self._fragments.append(frame.payload)
        if not frame.fin:
            return
        data = b"".join(self._fragments)
        kind = self._fragment_opcode
        self._fragments = []
        self._fragment_opcode = 0
        self._fragment_bytes = 0
        if kind == 0x2:
            self.on_message(data, True)
            return
        try:
            text = data.decode("utf-8")
        except UnicodeDecodeError:
            return self._fail(1007, "invalid UTF-8")
        self.on_message(text, False)


def _reject(wfile, status: int, text: str, headers: dict[str, str] | None = None) -> None:
    extra = "".join(f"{k}: {v}\r\n" for k, v in (headers or {}).items())
    wfile.write(f"HTTP/1.1 {status} {text}\r\n{extra}Connection: close\r\nContent-Length: 0\r\n\r\n".encode("ascii"))


_KEY = re.compile(r"^[A-Za-z0-9+/]{22}==$")
_UPGRADE_TOKEN = re.compile(r"(^|,\s*)upgrade(\s*,|$)", re.IGNORECASE)


def websocket_handler(*, max_payload: int = DEFAULT_MAX_PAYLOAD, on_connection: Callable[[Connection], None]):
    """Return a `socketserver.StreamRequestHandler` class that speaks WebSocket.

    Use it with `socketserver.ThreadingTCPServer((host, port), websocket_handler(...))`.
    """

    class Handler(socketserver.StreamRequestHandler):
        rbufsize = 0  # no read-ahead: bytes after the headers belong to the frame parser

        def handle(self) -> None:
            sock = self.request
            sock.settimeout(10)
            try:
                line = self.rfile.readline(65537).decode("latin-1").split()
                headers = http.client.parse_headers(self.rfile)
            except (OSError, http.client.HTTPException, ValueError):
                return
            if len(line) != 3:
                return _reject(self.wfile, 400, "Bad Request")

            def header(name: str) -> str:
                return ", ".join(v.strip() for v in headers.get_all(name, []))

            key = header("sec-websocket-key")
            if line[0] != "GET" or header("upgrade").lower() != "websocket" or not _UPGRADE_TOKEN.search(header("connection")):
                return _reject(self.wfile, 400, "Bad Request")
            if header("sec-websocket-version") != "13":
                return _reject(self.wfile, 426, "Upgrade Required", {"Sec-WebSocket-Version": "13"})
            try:
                key_ok = bool(_KEY.match(key)) and len(base64.b64decode(key, validate=True)) == 16
            except binascii.Error:
                key_ok = False
            if not key_ok:
                return _reject(self.wfile, 400, "Bad Request")
            sock.sendall(
                (
                    "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                    f"Sec-WebSocket-Accept: {accept_key(key)}\r\n\r\n"
                ).encode("ascii")
            )
            sock.settimeout(None)
            conn = Connection(sock, max_payload)
            on_connection(conn)
            conn.run()

    return Handler


def chat_handler():
    """Return a handler class for the chat server (see the specification)."""
    rooms: dict[str, dict[str, Connection]] = {}
    lock = threading.RLock()

    def send(conn: Connection, obj: dict) -> None:
        conn.send(json.dumps(obj))

    def on_connection(conn: Connection) -> None:
        state: dict[str, str] | None = None

        def on_message(text, is_binary) -> None:
            nonlocal state
            try:
                if is_binary:
                    raise ValueError("binary")
                msg = json.loads(text)
            except ValueError:
                return send(conn, {"type": "error", "message": "invalid JSON"})
            kind = msg.get("type") if isinstance(msg, dict) else None
            with lock:
                if kind == "join":
                    if state:
                        return send(conn, {"type": "error", "message": "already joined"})
                    room, name = msg.get("room"), msg.get("name")
                    if not isinstance(room, str) or not room or not isinstance(name, str) or not name:
                        return send(conn, {"type": "error", "message": "room and name are required"})
                    members = rooms.setdefault(room, {})
                    if name in members:
                        return send(conn, {"type": "error", "message": "name taken"})
                    for other in list(members.values()):
                        send(other, {"type": "joined-notice", "name": name})
                    members[name] = conn
                    state = {"room": room, "name": name}
                    return send(conn, {"type": "joined", "room": room, "members": list(members)})
                if kind == "say":
                    if not state:
                        return send(conn, {"type": "error", "message": "join a room first"})
                    text_value = msg.get("text")
                    if not isinstance(text_value, str) or not 1 <= len(text_value) <= 500:
                        return send(conn, {"type": "error", "message": "text must be 1-500 characters"})
                    for member in list(rooms[state["room"]].values()):
                        send(member, {"type": "message", "room": state["room"], "from": state["name"], "text": text_value})
                    return
                send(conn, {"type": "error", "message": "unknown message type"})

        def on_close(code: int, reason: str) -> None:
            nonlocal state
            with lock:
                if not state:
                    return
                members = rooms[state["room"]]
                del members[state["name"]]
                if not members:
                    del rooms[state["room"]]
                for other in list(members.values()):
                    send(other, {"type": "left", "name": state["name"]})
                state = None

        conn.on_message = on_message
        conn.on_close = on_close

    return websocket_handler(on_connection=on_connection)
