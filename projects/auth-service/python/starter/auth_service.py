"""SaaS auth service: one JSON HTTP service on http.server and sqlite3.

Implement base32_encode, base32_decode, hotp, totp and create_app. The constants
and HttpError are provided. create_app returns an object with make_server().
"""

import time

ACCESS_TTL_S = 900
REFRESH_TTL_MS = 30 * 24 * 3600 * 1000
VERIFY_TTL_MS = 24 * 3600 * 1000
RESET_TTL_MS = 3600 * 1000
LOCK_AFTER = 5
LOCK_MS = 15 * 60 * 1000
MAX_BODY = 100 * 1024


class HttpError(Exception):
    """Raise from a handler to produce {"error": {"code": ..., "message": ...}}."""

    def __init__(self, status, code, message=None, headers=None):
        super().__init__(message or code)
        self.status = status
        self.code = code
        self.message = message or code
        self.headers = headers or {}


def base32_encode(data: bytes) -> str:
    raise NotImplementedError("TODO: base32_encode")


def base32_decode(text: str) -> bytes:
    raise NotImplementedError("TODO: base32_decode")


def hotp(secret: bytes, counter: int, digits: int = 6) -> str:
    raise NotImplementedError("TODO: hotp")


def totp(secret: bytes, time_ms: int, step: int = 30, digits: int = 6) -> str:
    raise NotImplementedError("TODO: totp")


def create_app(db, mailer, now=None, secret="", password_cost=16384, base_url="https://app.example.com", app_name="Acme"):
    """Return an object with make_server(host="127.0.0.1", port=0) -> ThreadingHTTPServer (not serving yet)."""
    raise NotImplementedError("TODO: create_app")
