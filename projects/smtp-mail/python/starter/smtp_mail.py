"""MIME builder, raw SMTP client and retry queue: starter. Replace every TODO."""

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


_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


def format_date(date: datetime) -> str:
    """RFC 5322 date in UTC, for example `Tue, 14 Nov 2023 22:13:20 +0000`. Naive datetimes are UTC."""
    d = date.astimezone(timezone.utc) if date.tzinfo else date
    return f"{_DAYS[d.weekday()]}, {d.day:02d} {_MONTHS[d.month - 1]} {d.year:04d} {d:%H:%M:%S} +0000"


def encode_header(value: str) -> str:
    raise NotImplementedError("TODO: encode_header")


def format_address(value: str | Address) -> str:
    raise NotImplementedError("TODO: format_address")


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
    raise NotImplementedError("TODO: build_message")


def dot_stuff(message: str) -> str:
    raise NotImplementedError("TODO: dot_stuff")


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
    raise NotImplementedError("TODO: send_mail")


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

    def deliver(self, job: Job) -> DeliveryResult:
        raise NotImplementedError("TODO: MailQueue.deliver")

    def stats(self) -> dict[str, int]:
        raise NotImplementedError("TODO: MailQueue.stats")
