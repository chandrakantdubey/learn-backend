import hashlib
import hmac
import io
import json
from urllib.parse import parse_qs, urlsplit

SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}
MAX_FORM_BYTES = 64 * 1024
DEFAULT_PORTS = {"http": 80, "https": 443}


def csrf_token(session_id, secret):
    return hmac.new(secret.encode(), session_id.encode(), hashlib.sha256).hexdigest()


def verify_csrf_token(session_id, token, secret):
    if not isinstance(token, str) or not isinstance(session_id, str):
        return False
    expected = csrf_token(session_id, secret).encode()
    # Compare bytes: compare_digest raises TypeError for non-ASCII str.
    return hmac.compare_digest(token.encode(), expected)


def _origin_of(value):
    """scheme://host[:port] of an http(s) URL, or None."""
    try:
        parts = urlsplit(value)
        port = parts.port
    except ValueError:
        return None
    if parts.scheme not in DEFAULT_PORTS or not parts.hostname:
        return None
    host = parts.hostname  # lower-cased, user info removed
    if ":" in host:
        host = f"[{host}]"
    origin = f"{parts.scheme}://{host}"
    if port is not None and port != DEFAULT_PORTS[parts.scheme]:
        origin += f":{port}"
    return origin


def check_provenance(method, headers, allowed_origins):
    if method.upper() in SAFE_METHODS:
        return True, "safe_method"

    site = headers.get("sec-fetch-site")
    if site is not None:
        if site in ("same-origin", "none"):
            return True, "fetch_metadata"
        return False, "cross_site"

    origin = headers.get("origin")
    if origin is not None:
        if origin in allowed_origins:
            return True, "origin"
        return False, "origin_not_allowed"

    referer = headers.get("referer")
    if referer is not None:
        if _origin_of(referer) in allowed_origins:
            return True, "referer"
        return False, "referer_not_allowed"

    return False, "no_provenance"


def _reject(start_response, status, body):
    payload = json.dumps(body, separators=(",", ":")).encode()
    start_response(status, [("Content-Type", "application/json")])
    return [payload]


def _request_headers(environ):
    headers = {}
    for key, value in environ.items():
        if key.startswith("HTTP_"):
            headers[key[5:].lower().replace("_", "-")] = value
    if "CONTENT_TYPE" in environ:
        headers["content-type"] = environ["CONTENT_TYPE"]
    return headers


def csrf_protect(app, allowed_origins, secret=None, get_session_id=None):
    def protected(environ, start_response):
        headers = _request_headers(environ)
        ok, reason = check_provenance(environ["REQUEST_METHOD"], headers, allowed_origins)
        if not ok:
            return _reject(start_response, "403 Forbidden", {"error": "csrf", "reason": reason})
        if secret is None or reason == "safe_method":
            return app(environ, start_response)

        session_id = get_session_id(environ) if get_session_id else None
        if not isinstance(session_id, str) or session_id == "":
            return _reject(start_response, "403 Forbidden", {"error": "csrf", "reason": "session_missing"})

        token = headers.get("x-csrf-token")
        if token is None and headers.get("content-type", "").startswith("application/x-www-form-urlencoded"):
            try:
                length = int(environ.get("CONTENT_LENGTH", ""))
            except ValueError:
                length = -1
            if length < 0 or length > MAX_FORM_BYTES:
                return _reject(start_response, "413 Payload Too Large", {"error": "body_too_large"})
            body = environ["wsgi.input"].read(length)
            environ["wsgi.input"] = io.BytesIO(body)
            values = parse_qs(body.decode("utf-8", "replace"), keep_blank_values=True).get("_csrf")
            token = values[0] if values else None
        if token is None:
            return _reject(start_response, "403 Forbidden", {"error": "csrf", "reason": "token_missing"})
        if not verify_csrf_token(session_id, token, secret):
            return _reject(start_response, "403 Forbidden", {"error": "csrf", "reason": "token_invalid"})
        return app(environ, start_response)

    return protected
