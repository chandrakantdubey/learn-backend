import hashlib
import hmac


class WebhookError(Exception):
    def __init__(self, reason):
        super().__init__(reason)
        self.reason = reason


def _mac(secret, timestamp, body):
    return hmac.new(secret.encode(), f"{timestamp}.{body}".encode(), hashlib.sha256).hexdigest()


def sign_webhook(secret, timestamp, body):
    return f"t={timestamp},v1={_mac(secret, timestamp, body)}"


def verify_webhook(secret, header, body, now, tolerance=300):
    timestamp = None
    signatures = []
    for part in header.split(","):
        key, _, value = part.strip().partition("=")
        if key == "t":
            timestamp = value
        elif key == "v1" and value:
            signatures.append(value)
    try:
        t = int(timestamp)
    except (TypeError, ValueError):
        raise WebhookError("malformed")
    if not signatures:
        raise WebhookError("malformed")
    expected = _mac(secret, t, body)
    if not any(hmac.compare_digest(expected, s) for s in signatures):
        raise WebhookError("bad_signature")
    if abs(now - t) > tolerance:
        raise WebhookError("stale")
