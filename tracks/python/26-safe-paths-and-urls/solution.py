import ipaddress
import posixpath
from urllib.parse import urlsplit


class PathError(Exception):
    pass


class UnsafeURL(Exception):
    def __init__(self, reason):
        super().__init__(reason)
        self.reason = reason


def safe_join(base, user_path):
    if "\x00" in user_path:
        raise PathError("NUL byte")
    cleaned = user_path.replace("\\", "/")
    if cleaned.startswith("/"):
        raise PathError("absolute path")
    cleaned = posixpath.normpath(cleaned) if cleaned else "."
    if cleaned == ".." or cleaned.startswith("../"):
        raise PathError("escapes base")
    base = posixpath.normpath(base)
    return base if cleaned == "." else posixpath.join(base, cleaned)


def check_url(url, allowed_hosts=None):
    try:
        parts = urlsplit(url)
        host = parts.hostname
        parts.port  # raises ValueError for a bad port
    except ValueError:
        raise UnsafeURL("malformed")
    if not host:
        raise UnsafeURL("malformed")
    if parts.scheme not in ("http", "https"):
        raise UnsafeURL("scheme")
    if parts.username is not None or parts.password is not None or "@" in parts.netloc:
        raise UnsafeURL("userinfo")
    host = host.lower()
    if allowed_hosts is not None and host not in [h.lower() for h in allowed_hosts]:
        raise UnsafeURL("host_not_allowed")
    if host == "localhost" or host.endswith(".localhost"):
        raise UnsafeURL("private_address")
    try:
        ip = ipaddress.ip_address(host)
    except ValueError:
        return None
    if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_unspecified or ip.is_reserved:
        raise UnsafeURL("private_address")
    return None
