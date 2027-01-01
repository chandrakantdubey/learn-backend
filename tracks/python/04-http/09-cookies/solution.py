import re
from datetime import datetime, timezone

_TOKEN = re.compile(r"[!#$%&'*+\-.^_`|~0-9A-Za-z]+")
_COOKIE_OCTETS = re.compile(r"[\x21\x23-\x2b\x2d-\x3a\x3c-\x5b\x5d-\x7e]*")
_LABEL = re.compile(r"[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?")
_PATH_CHARS = re.compile(r"[\x20-\x3a\x3c-\x7e]*")
_MAX_PAIR = 4096
_MAX_ATTR = 1024
_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
_SAME_SITE = {"strict": "Strict", "lax": "Lax", "none": "None"}


def _is_quoted(v: str) -> bool:
    return len(v) >= 2 and v.startswith('"') and v.endswith('"')


def _valid_value(v: str) -> bool:
    inner = v[1:-1] if _is_quoted(v) else v
    return _COOKIE_OCTETS.fullmatch(inner) is not None


def _imf_fixdate(d: datetime) -> str:
    if not isinstance(d, datetime) or d.tzinfo is None:
        raise ValueError("expires must be a timezone-aware datetime")
    d = d.astimezone(timezone.utc)
    if d.year < 1601:
        raise ValueError("expires year out of range")
    return (
        f"{_DAYS[d.weekday()]}, {d.day:02d} {_MONTHS[d.month - 1]} {d.year:04d} "
        f"{d.hour:02d}:{d.minute:02d}:{d.second:02d} GMT"
    )


def _check_domain(domain: str) -> str:
    if not isinstance(domain, str):
        raise ValueError("domain must be a string")
    host = domain[1:] if domain.startswith(".") else domain
    if not host or len(host) > _MAX_ATTR:
        raise ValueError("invalid domain length")
    if not all(_LABEL.fullmatch(label) for label in host.split(".")):
        raise ValueError("invalid domain")
    return host


def _check_path(path: str) -> str:
    if not isinstance(path, str) or not path.startswith("/"):
        raise ValueError("path must start with /")
    if len(path) > _MAX_ATTR or _PATH_CHARS.fullmatch(path) is None:
        raise ValueError("invalid path")
    return path


def serialize_set_cookie(
    name,
    value,
    *,
    expires=None,
    max_age=None,
    domain=None,
    path=None,
    secure=False,
    http_only=False,
    same_site=None,
    partitioned=False,
):
    if not isinstance(name, str) or _TOKEN.fullmatch(name) is None:
        raise ValueError("invalid cookie name")
    if not isinstance(value, str) or not _valid_value(value):
        raise ValueError("invalid cookie value")
    if len(name) + len(value) > _MAX_PAIR:
        raise ValueError("cookie too large")

    secure = secure is True
    lower = name.lower()
    if lower.startswith("__secure-") and not secure:
        raise ValueError("__Secure- requires Secure")
    if lower.startswith("__host-"):
        if not secure:
            raise ValueError("__Host- requires Secure")
        if path != "/":
            raise ValueError("__Host- requires Path=/")
        if domain is not None:
            raise ValueError("__Host- forbids Domain")

    parts = [f"{name}={value}"]
    if expires is not None:
        parts.append(f"Expires={_imf_fixdate(expires)}")
    if max_age is not None:
        if isinstance(max_age, bool) or not isinstance(max_age, int):
            raise ValueError("max_age must be an integer")
        parts.append(f"Max-Age={max_age}")
    if domain is not None:
        parts.append(f"Domain={_check_domain(domain)}")
    if path is not None:
        parts.append(f"Path={_check_path(path)}")
    if secure:
        parts.append("Secure")
    if http_only is True:
        parts.append("HttpOnly")
    if same_site is not None:
        canonical = _SAME_SITE.get(same_site.lower()) if isinstance(same_site, str) else None
        if canonical is None:
            raise ValueError("invalid same_site")
        if canonical == "None" and not secure:
            raise ValueError("SameSite=None requires Secure")
        parts.append(f"SameSite={canonical}")
    if partitioned is True:
        if not secure:
            raise ValueError("Partitioned requires Secure")
        parts.append("Partitioned")
    return "; ".join(parts)


def parse_cookie_header(header):
    if not isinstance(header, str) or header == "":
        return []
    pairs = []
    for piece in header.split(";"):
        name, eq, raw = piece.partition("=")
        if not eq:
            continue
        name = name.strip(" \t")
        raw = raw.strip(" \t")
        if _TOKEN.fullmatch(name) is None or not _valid_value(raw):
            continue
        if len(name) + len(raw) > _MAX_PAIR:
            continue
        pairs.append((name, raw[1:-1] if _is_quoted(raw) else raw))
    return pairs
