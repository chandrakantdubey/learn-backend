import hashlib
from email.utils import formatdate, parsedate_to_datetime


def make_etag(body):
    return '"' + hashlib.sha256(body).hexdigest()[:16] + '"'


def format_http_date(unix_seconds):
    return formatdate(unix_seconds, usegmt=True)


def _strip_weak(tag):
    tag = tag.strip()
    return tag[2:] if tag.startswith("W/") else tag


def conditional_status(headers, etag, last_modified):
    if "if-none-match" in headers:
        value = headers["if-none-match"].strip()
        if value == "*":
            return 304
        wanted = _strip_weak(etag)
        return 304 if any(_strip_weak(t) == wanted for t in value.split(",")) else 200
    if "if-modified-since" in headers:
        try:
            since = parsedate_to_datetime(headers["if-modified-since"]).timestamp()
        except (TypeError, ValueError):
            return 200
        return 304 if int(last_modified) <= since else 200
    return 200
