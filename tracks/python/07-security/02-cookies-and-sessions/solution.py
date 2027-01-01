import re
from urllib.parse import quote, unquote

TOKEN = re.compile(r"^[A-Za-z0-9!#$%&'*+\-.^_`|~]+$")
BAD_ATTR = re.compile(r"[;\x00-\x1f\x7f]")


def parse_cookie_header(header):
    cookies = {}
    for pair in header.split(";"):
        name, sep, value = pair.strip().partition("=")
        name = name.strip()
        if not sep or not name or name in cookies:
            continue
        value = value.strip()
        if len(value) >= 2 and value[0] == '"' and value[-1] == '"':
            value = value[1:-1]
        cookies[name] = unquote(value)
    return cookies


def serialize_set_cookie(name, value, *, max_age=None, path=None, domain=None, secure=False, http_only=False, same_site=None):
    if not isinstance(name, str) or not TOKEN.fullmatch(name):
        raise ValueError("invalid cookie name")
    if same_site is not None and same_site not in ("Strict", "Lax", "None"):
        raise ValueError("invalid SameSite")
    if same_site == "None" and not secure:
        raise ValueError("SameSite=None requires Secure")
    if max_age is not None and (isinstance(max_age, bool) or not isinstance(max_age, int)):
        raise ValueError("Max-Age must be an integer")
    for attr in (path, domain):
        if attr is not None and BAD_ATTR.search(attr):
            raise ValueError("invalid attribute value")
    parts = [f"{name}={quote(value, safe='')}"]
    if max_age is not None:
        parts.append(f"Max-Age={max_age}")
    if path is not None:
        parts.append(f"Path={path}")
    if domain is not None:
        parts.append(f"Domain={domain}")
    if secure:
        parts.append("Secure")
    if http_only:
        parts.append("HttpOnly")
    if same_site is not None:
        parts.append(f"SameSite={same_site}")
    return "; ".join(parts)
