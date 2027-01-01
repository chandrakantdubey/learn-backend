import base64
import re
import secrets


def _text(value) -> str:
    return "" if value is None else str(value)


_HTML = {"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}


def escape_html(value) -> str:
    return re.sub(r"[&<>\"']", lambda m: _HTML[m.group()], _text(value))


_ATTR = re.compile(r"[\x00-\x2b\x2f\x3a-\x40\x5b-\x5e\x60\x7b-\x7f]")


def escape_attr(value) -> str:
    """Everything but letters, digits and , . _ - becomes &#xHH;. Non-ASCII is kept."""
    return _ATTR.sub(lambda m: "&#x%X;" % ord(m.group()), _text(value))


_JS = re.compile("[\\\\'\"`<>&$\x00-\x1f\x7f\u2028\u2029]")


def escape_js_string(value) -> str:
    def one(m):
        c = m.group()
        return "\\\\" if c == "\\" else "\\u%04X" % ord(c)

    return _JS.sub(one, _text(value))


_SCHEMES = {"http", "https", "mailto"}


def safe_url(url) -> str | None:
    # Browsers ignore tab, CR and LF anywhere and trim leading/trailing controls and spaces.
    s = re.sub(r"[\t\n\r]", "", _text(url)).strip("".join(chr(i) for i in range(0x21)))
    if s == "" or re.search(r"[\x00-\x1f\x7f]", s):
        return None
    end = re.search(r"[/?#]", s)
    prefix = s[: end.start()] if end else s
    if "&" in prefix:  # possible character reference in the scheme
        return None
    if ":" not in prefix:
        return s  # relative reference
    return s if prefix.split(":", 1)[0].lower() in _SCHEMES else None


_CONTEXTS = {
    "html": escape_html,
    "attr": escape_attr,
    "js": escape_js_string,
    "url": lambda v: escape_attr(safe_url(v) or "#"),
}
_PATH = re.compile(r"[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)*")


def _lookup(data, path):
    value = data
    for key in path.split("."):
        if not isinstance(value, dict) or key not in value:
            return ""
        value = value[key]
    return value


def render_template(template: str, data: dict) -> str:
    out = []
    pos = 0
    while True:
        start = template.find("{{", pos)
        if start == -1:
            out.append(template[pos:])
            return "".join(out)
        end = template.find("}}", start + 2)
        if end == -1:
            raise ValueError("unclosed {{")
        out.append(template[pos:start])
        tag = template[start + 2 : end].strip()
        context, sep, path = tag.partition(":")
        if not sep:
            context, path = "html", tag
        context, path = context.strip(), path.strip()
        if context not in _CONTEXTS:
            raise ValueError("unknown context: " + context)
        if not _PATH.fullmatch(path):
            raise ValueError("invalid path: " + path)
        out.append(_CONTEXTS[context](_lookup(data, path)))
        pos = end + 2


def generate_nonce(random_bytes=secrets.token_bytes) -> str:
    raw = random_bytes(16)
    if len(raw) != 16:
        raise ValueError("random source returned the wrong number of bytes")
    return base64.b64encode(raw).decode("ascii")


_NONCE = re.compile(r"[A-Za-z0-9+/]{22,}={0,2}")
_SOURCE = re.compile(r"[^\s;,\x00-\x1f\x7f]+")


def _sources(name, items):
    for item in items:
        if not isinstance(item, str) or not _SOURCE.fullmatch(item):
            raise ValueError(f"invalid {name} source: {item!r}")
    return list(items)


def build_csp(nonce, img_src=(), connect_src=(), report_uri=None) -> str:
    if not isinstance(nonce, str) or not _NONCE.fullmatch(nonce):
        raise ValueError("invalid nonce")
    directives = [
        "default-src 'self'",
        f"script-src 'nonce-{nonce}' 'strict-dynamic'",
        "object-src 'none'",
        "base-uri 'none'",
        "frame-ancestors 'none'",
    ]
    img = _sources("img-src", img_src)
    if img:
        directives.append(" ".join(["img-src", "'self'", *img]))
    conn = _sources("connect-src", connect_src)
    if conn:
        directives.append(" ".join(["connect-src", "'self'", *conn]))
    if report_uri is not None:
        directives.append("report-uri " + _sources("report-uri", [report_uri])[0])
    return "; ".join(directives)
