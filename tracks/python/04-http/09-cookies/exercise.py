"""Set-Cookie serializer and Cookie parser (RFC 6265, rfc6265bis)."""

from datetime import datetime


def serialize_set_cookie(
    name: str,
    value: str,
    *,
    expires: datetime | None = None,
    max_age: int | None = None,
    domain: str | None = None,
    path: str | None = None,
    secure: bool = False,
    http_only: bool = False,
    same_site: str | None = None,
    partitioned: bool = False,
) -> str:
    raise NotImplementedError("TODO: serialize_set_cookie")


def parse_cookie_header(header: str | None) -> list[tuple[str, str]]:
    raise NotImplementedError("TODO: parse_cookie_header")
