"""MIME builder, raw SMTP client and retry queue: reference solution."""

from __future__ import annotations

import base64
import re
import secrets
import socket
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Callable
from urllib.parse import quote

TEMPORARY = "temporary"
PERMANENT = "permanent"
NETWORK = "network"
PROTOCOL = "protocol"
INVALID = "invalid"


class MailError(Exception):
    """A mail failure. `category` is one of the constants above; `code` is the SMTP code or None."""

    def __init__(self, category: str, message: str, code: int | None = None):
        super().__init__(message)
        self.category = category
        self.message = message
        self.code = code

    @property
    def retryable(self) -> bool:
        return self.category in (TEMPORARY, NETWORK)


@dataclass
class Address:
    address: str
    name: str = ""


@dataclass
class Attachment:
    filename: str
    content: bytes | str
    content_type: str = "application/octet-stream"


@dataclass
class Auth:
    user: str
    password: str


@dataclass
class Rejection:
    address: str
    code: int | None
    message: str


@dataclass
class SendResult:
    accepted: list[str]
    rejected: list[Rejection]
    response: str


@dataclass
class Job:
    from_addr: str
    to: list[str]
    message: str


@dataclass
class DeliveryResult:
    status: str  # "sent", "partial" or "failed"
    attempts: int
    delivered: list[str] = field(default_factory=list)
    failed: list[Rejection] = field(default_factory=list)


def _invalid(message: str) -> MailError:
    return MailError(INVALID, message)


def _has_line_break(s: str) -> bool:
    return "\r" in s or "\n" in s


def _is_ascii(s: str) -> bool:
    return all(0x20 <= ord(c) <= 0x7E for c in s)


# ------------------------------------------------------------------ headers and addresses


def encode_header(value: str) -> str:
    if _has_line_break(value):
        raise _invalid("header value contains a line break")
    if _is_ascii(value):
        return value
    words: list[str] = []
    chunk: list[str] = []
    size = 0

    def flush() -> None:
        nonlocal chunk, size
        if chunk:
            encoded = base64.b64encode("".join(chunk).encode("utf-8")).decode("ascii")
            words.append(f"=?UTF-8?B?{encoded}?=")
        chunk, size = [], 0

    for ch in value:
        n = len(ch.encode("utf-8"))
        if size + n > 45:
            flush()
        chunk.append(ch)
        size += n
    flush()
    return "\r\n ".join(words)


_ADDRESS = re.compile(r'[^\s<>@"\\,;:()\[\]]+@[^\s<>@"\\,;:()\[\]]+')


def _check_address(address) -> str:
    if not isinstance(address, str) or not _ADDRESS.fullmatch(address) or not _is_ascii(address):
        raise _invalid(f"invalid address: {address!r}")
    return address


def format_address(value: str | Address) -> str:
    if isinstance(value, str):
        return _check_address(value)
    if not isinstance(value, Address):
        raise _invalid("address must be a string or Address")
    address = _check_address(value.address)
    name = value.name
    if not name:
        return address
    if _has_line_break(name):
        raise _invalid("name contains a line break")
    if not _is_ascii(name):
        return f"{encode_header(name)} <{address}>"
    if re.fullmatch(r"[A-Za-z0-9 ]+", name):
        return f"{name} <{address}>"
    escaped = name.replace("\\", "\\\\").replace('"', '\\"')
    return f'"{escaped}" <{address}>'


# ------------------------------------------------------------------ message builder


def _wrap76(data: bytes) -> str:
    text = base64.b64encode(data).decode("ascii")
    return "\r\n".join(text[i : i + 76] for i in range(0, len(text), 76))


def _part(content_type: str, body: bytes | str, extra: list[str] | None = None) -> str:
    content = body if isinstance(body, bytes) else body.encode("utf-8")
    lines = [f"Content-Type: {content_type}", "Content-Transfer-Encoding: base64", *(extra or []), "", _wrap76(content)]
    return "\r\n".join(lines)


def _multipart(kind: str, parts: list[str]) -> tuple[str, str]:
    boundary = f"=_b_{secrets.token_hex(12)}"
    body = "\r\n".join(f"--{boundary}\r\n{p}" for p in parts)
    return f'multipart/{kind}; boundary="{boundary}"', f"{body}\r\n--{boundary}--"


def _attachment_part(att: Attachment) -> str:
    name = att.filename
    if not isinstance(name, str) or name == "" or re.search(r'[\r\n"/\\]', name):
        raise _invalid(f"invalid attachment filename {name!r}")
    ctype = att.content_type
    if _has_line_break(ctype):
        raise _invalid("invalid content type")
    fallback = "".join(c if 0x20 <= ord(c) <= 0x7E else "_" for c in name)
    disposition = f'Content-Disposition: attachment; filename="{fallback}"'
    if not _is_ascii(name):
        disposition += f"; filename*=UTF-8''{quote(name, safe='-_.!~*()' + chr(39))}"
    return _part(f'{ctype}; name="{fallback}"', att.content, [disposition])


_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


def format_date(date: datetime) -> str:
    """RFC 5322 date in UTC, for example `Tue, 14 Nov 2023 22:13:20 +0000`. Naive datetimes are UTC."""
    d = date.astimezone(timezone.utc) if date.tzinfo else date
    return f"{_DAYS[d.weekday()]}, {d.day:02d} {_MONTHS[d.month - 1]} {d.year:04d} {d:%H:%M:%S} +0000"


def build_message(
    *,
    from_addr: str | Address,
    to: list[str | Address],
    subject: str,
    text: str | None = None,
    html: str | None = None,
    cc: list[str | Address] | None = None,
    attachments: list[Attachment] | None = None,
    date: datetime | None = None,
    message_id: str | None = None,
) -> str:
    cc = cc or []
    attachments = attachments or []
    if not isinstance(to, (list, tuple)) or len(to) == 0:
        raise _invalid("at least one recipient is required")
    if not isinstance(subject, str):
        raise _invalid("subject is required")
    if text is None and html is None:
        raise _invalid("text or html is required")
    from_text = format_address(from_addr)
    sender = from_addr if isinstance(from_addr, str) else from_addr.address
    if message_id is not None and not re.fullmatch(r"<[^<>\s@]+@[^<>\s@]+>", message_id):
        raise _invalid("invalid message id")
    mid = message_id if message_id is not None else f"<{secrets.token_hex(12)}@{sender.split('@')[1]}>"

    single: str | None = None
    content_type = body = ""
    if text is not None and html is not None:
        content_type, body = _multipart("alternative", [_part("text/plain; charset=utf-8", text), _part("text/html; charset=utf-8", html)])
    elif text is not None:
        single = _part("text/plain; charset=utf-8", text)
    else:
        single = _part("text/html; charset=utf-8", html)

    if attachments:
        inner = single if single is not None else f"Content-Type: {content_type}\r\n\r\n{body}"
        content_type, body = _multipart("mixed", [inner, *[_attachment_part(a) for a in attachments]])
        single = None

    fold = ",\r\n "
    headers = [
        f"From: {from_text}",
        "To: " + fold.join(format_address(a) for a in to),
        *(["Cc: " + fold.join(format_address(a) for a in cc)] if cc else []),
        f"Subject: {encode_header(subject)}",
        f"Date: {format_date(date or datetime.now(timezone.utc))}",
        f"Message-ID: {mid}",
        "MIME-Version: 1.0",
    ]
    tail = single if single is not None else f"Content-Type: {content_type}\r\n\r\n{body}"
    return "\r\n".join(headers) + "\r\n" + tail + "\r\n"


def dot_stuff(message: str) -> str:
    normalized = re.sub(r"\r\n|\r|\n", "\r\n", message)
    stuffed = re.sub(r"(^|\r\n)\.", r"\1..", normalized)
    return stuffed if stuffed.endswith("\r\n") else stuffed + "\r\n"


# ------------------------------------------------------------------ SMTP client


def _category_for(code: int) -> str:
    if 400 <= code < 500:
        return TEMPORARY
    return PERMANENT if code >= 500 else PROTOCOL


@dataclass
class _Reply:
    code: int
    lines: list[str]

    @property
    def text(self) -> str:
        return "\n".join(self.lines)


_REPLY_LINE = re.compile(r"(\d{3})([ -])(.*)", re.DOTALL)


class _Session:
    def __init__(self, sock: socket.socket, timeout: float):
        self.sock = sock
        self.timeout = timeout
        self.buffer = b""
        self.pending: list[tuple[int, str]] = []

    def send(self, line: str) -> None:
        try:
            self.sock.sendall(line.encode("utf-8") + b"\r\n")
        except OSError as err:
            raise MailError(NETWORK, f"socket error: {err}") from err

    def read_reply(self) -> _Reply:
        deadline = time.monotonic() + self.timeout
        while True:
            while True:
                nl = self.buffer.find(b"\n")
                if nl == -1:
                    break
                line = self.buffer[:nl].rstrip(b"\r").decode("utf-8", errors="replace")
                self.buffer = self.buffer[nl + 1 :]
                m = _REPLY_LINE.fullmatch(line)
                if not m:
                    raise MailError(PROTOCOL, f"malformed reply: {line!r}")
                self.pending.append((int(m[1]), m[3]))
                if m[2] == " ":
                    lines, self.pending = self.pending, []
                    return _Reply(lines[0][0], [t for _, t in lines])
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                raise MailError(NETWORK, "timed out waiting for the server")
            self.sock.settimeout(remaining)
            try:
                chunk = self.sock.recv(65536)
            except socket.timeout:
                raise MailError(NETWORK, "timed out waiting for the server") from None
            except OSError as err:
                raise MailError(NETWORK, f"socket error: {err}") from err
            if not chunk:
                raise MailError(NETWORK, "connection closed unexpectedly")
            self.buffer += chunk

    def command(self, line: str, ok: list[int], what: str | None = None) -> _Reply:
        self.send(line)
        reply = self.read_reply()
        if reply.code not in ok:
            raise _fail(reply, what or line)
        return reply


def _fail(reply: _Reply, what: str) -> MailError:
    return MailError(_category_for(reply.code), f"{what}: {reply.code} {reply.text}", reply.code)


def send_mail(
    *,
    host: str,
    port: int,
    from_addr: str,
    to: list[str],
    message: str,
    auth: Auth | None = None,
    helo_name: str = "localhost",
    timeout: float = 5.0,
) -> SendResult:
    _check_address(from_addr)
    for address in to:
        _check_address(address)
    if len(to) == 0:
        raise _invalid("at least one recipient is required")

    try:
        sock = socket.create_connection((host, port), timeout=timeout)
    except socket.timeout:
        raise MailError(NETWORK, "timed out connecting to the server") from None
    except OSError as err:
        raise MailError(NETWORK, f"socket error: {err}") from err
    session = _Session(sock, timeout)
    try:
        greeting = session.read_reply()
        if greeting.code != 220:
            raise _fail(greeting, "greeting")

        session.send(f"EHLO {helo_name}")
        ehlo = session.read_reply()
        if ehlo.code >= 500:
            session.send(f"HELO {helo_name}")
            ehlo = session.read_reply()
        if ehlo.code != 250:
            raise _fail(ehlo, "EHLO")
        extensions = [line.upper() for line in ehlo.lines[1:]]
        size_limit = None
        for ext in extensions:
            m = re.match(r"SIZE (\d+)", ext)
            if m:
                size_limit = int(m[1])
                break

        if auth is not None:
            if not any(re.match(r"AUTH\b.*\bPLAIN\b", e) for e in extensions):
                raise MailError(PERMANENT, "server does not offer AUTH PLAIN")
            token = base64.b64encode(f"\0{auth.user}\0{auth.password}".encode()).decode("ascii")
            session.command(f"AUTH PLAIN {token}", [235], "AUTH")
        if size_limit is not None and len(message.encode("utf-8")) > size_limit:
            raise MailError(PERMANENT, f"message exceeds the server size limit of {size_limit} bytes", 552)

        session.command(f"MAIL FROM:<{from_addr}>", [250], "MAIL FROM")
        accepted: list[str] = []
        rejected: list[Rejection] = []
        first_rejection: _Reply | None = None
        for address in to:
            session.send(f"RCPT TO:<{address}>")
            reply = session.read_reply()
            if reply.code in (250, 251):
                accepted.append(address)
            else:
                rejected.append(Rejection(address, reply.code, reply.text))
                first_rejection = first_rejection or reply
        if not accepted:
            raise _fail(first_rejection, "RCPT TO")

        session.command("DATA", [354], "DATA")
        try:
            sock.sendall((dot_stuff(message) + ".\r\n").encode("utf-8"))
        except OSError as err:
            raise MailError(NETWORK, f"socket error: {err}") from err
        final = session.read_reply()
        if final.code != 250:
            raise _fail(final, "message")
        return SendResult(accepted, rejected, f"{final.code} {final.text}")
    finally:
        _quit(sock)


def _quit(sock: socket.socket) -> None:
    """Send QUIT, half-close, give the server a moment to answer, then close."""
    try:
        sock.sendall(b"QUIT\r\n")
        sock.shutdown(socket.SHUT_WR)
        sock.settimeout(0.2)
        while sock.recv(4096):
            pass
    except OSError:
        pass
    finally:
        sock.close()


# ------------------------------------------------------------------ queue


def _default_backoff(attempt: int) -> float:
    return 1.0 * 2 ** (attempt - 1)


class MailQueue:
    """Retries deliveries. `backoff(attempt)` returns seconds to wait; `sleep(seconds)` waits."""

    def __init__(
        self,
        send: Callable[[Job], SendResult],
        max_attempts: int = 5,
        backoff: Callable[[int], float] = _default_backoff,
        sleep: Callable[[float], None] = time.sleep,
    ):
        self._send = send
        self._max_attempts = max_attempts
        self._backoff = backoff
        self._sleep = sleep
        self._counters = {"sent": 0, "partial": 0, "failed": 0}

    def deliver(self, job: Job) -> DeliveryResult:
        todo = list(job.to)
        delivered: list[str] = []
        failed: list[Rejection] = []
        attempts = 0
        while todo and attempts < self._max_attempts:
            attempts += 1
            again: list[Rejection] = []
            try:
                result = self._send(Job(job.from_addr, list(todo), job.message))
                delivered.extend(result.accepted)
                for r in result.rejected:
                    (again if r.code is not None and 400 <= r.code < 500 else failed).append(r)
            except Exception as err:  # noqa: BLE001 - unknown errors are final failures
                code = err.code if isinstance(err, MailError) else None
                entries = [Rejection(address, code, str(err)) for address in todo]
                if isinstance(err, MailError) and err.retryable:
                    again = entries
                else:
                    failed.extend(entries)
            todo = [r.address for r in again]
            if todo and attempts >= self._max_attempts:
                failed.extend(again)
            if todo and attempts < self._max_attempts:
                self._sleep(self._backoff(attempts))
            if attempts >= self._max_attempts:
                todo = []
        status = "sent" if not failed else "failed" if not delivered else "partial"
        self._counters[status] += 1
        return DeliveryResult(status, attempts, delivered, failed)

    def stats(self) -> dict[str, int]:
        return dict(self._counters)
