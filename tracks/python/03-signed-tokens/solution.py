import base64
import hashlib
import hmac
import json


class TokenError(Exception):
    def __init__(self, reason):
        super().__init__(reason)
        self.reason = reason


def _b64(data):
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _unb64(text):
    try:
        return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))
    except Exception:
        raise TokenError("malformed")


def _mac(secret, signing_input):
    return hmac.new(secret.encode(), signing_input.encode(), hashlib.sha256).digest()


def sign(payload, secret, now, ttl):
    header = _b64(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
    body = _b64(json.dumps({**payload, "exp": now + ttl}, separators=(",", ":")).encode())
    return f"{header}.{body}.{_b64(_mac(secret, header + '.' + body))}"


def verify(token, secret, now):
    parts = token.split(".") if isinstance(token, str) else []
    if len(parts) != 3:
        raise TokenError("malformed")
    header_b64, body_b64, sig_b64 = parts
    try:
        header = json.loads(_unb64(header_b64))
        body = json.loads(_unb64(body_b64))
    except (ValueError, TypeError):
        raise TokenError("malformed")
    if not isinstance(header, dict) or header.get("alg") != "HS256" or not isinstance(body, dict):
        raise TokenError("malformed")
    expected = _mac(secret, header_b64 + "." + body_b64)
    if not hmac.compare_digest(expected, _unb64(sig_b64)):
        raise TokenError("bad_signature")
    if now >= body.get("exp", 0):
        raise TokenError("expired")
    return body
