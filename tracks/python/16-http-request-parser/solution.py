import re
from urllib.parse import parse_qsl


class HttpParseError(Exception):
    pass


def parse_request(raw):
    end = raw.find(b"\r\n\r\n")
    if end < 0:
        return None
    lines = raw[:end].decode("latin-1").split("\r\n")
    parts = lines[0].split(" ")
    if len(parts) != 3:
        raise HttpParseError("bad request line")
    method, target, version = parts
    if not re.fullmatch(r"[A-Z]+", method):
        raise HttpParseError("bad method")
    if version not in ("HTTP/1.0", "HTTP/1.1"):
        raise HttpParseError("bad version")
    headers = {}
    for line in lines[1:]:
        name, sep, value = line.partition(":")
        if not sep or not name:
            raise HttpParseError("bad header")
        name = name.lower()
        value = value.strip()
        headers[name] = f"{headers[name]}, {value}" if name in headers else value
    length = 0
    if "content-length" in headers:
        if not re.fullmatch(r"\d+", headers["content-length"]):
            raise HttpParseError("bad content-length")
        length = int(headers["content-length"])
    body_start = end + 4
    if len(raw) < body_start + length:
        return None
    path, _, query = target.partition("?")
    parsed = {}
    for k, v in parse_qsl(query, keep_blank_values=True):
        parsed.setdefault(k, v)
    return {
        "method": method,
        "target": target,
        "path": path,
        "query": parsed,
        "version": version,
        "headers": headers,
        "body": raw[body_start : body_start + length],
        "consumed": body_start + length,
    }
