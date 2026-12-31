import base64
import hashlib
import hmac
import os

PREFIX = "pbkdf2_sha256"


def pbkdf2(password, salt, iterations, dklen):
    blocks = []
    for index in range(1, -(-dklen // 32) + 1):
        u = hmac.new(password, salt + index.to_bytes(4, "big"), hashlib.sha256).digest()
        t = int.from_bytes(u, "big")
        for _ in range(iterations - 1):
            u = hmac.new(password, u, hashlib.sha256).digest()
            t ^= int.from_bytes(u, "big")
        blocks.append(t.to_bytes(32, "big"))
    return b"".join(blocks)[:dklen]


def hash_password(password, salt=None, iterations=600000):
    salt = os.urandom(16) if salt is None else salt
    digest = pbkdf2(password.encode(), salt, iterations, 32)
    return "$".join([PREFIX, str(iterations), base64.b64encode(salt).decode(), base64.b64encode(digest).decode()])


def _parse(encoded):
    try:
        prefix, iterations, salt, digest = encoded.split("$")
        if prefix != PREFIX or not iterations.isdigit() or int(iterations) < 1:
            return None
        return int(iterations), base64.b64decode(salt, validate=True), base64.b64decode(digest, validate=True)
    except Exception:
        return None


def verify_password(password, encoded):
    parsed = _parse(encoded) if isinstance(encoded, str) else None
    if parsed is None:
        return False
    iterations, salt, expected = parsed
    actual = pbkdf2(password.encode(), salt, iterations, len(expected))
    return hmac.compare_digest(actual, expected)


def needs_rehash(encoded, min_iterations):
    parsed = _parse(encoded) if isinstance(encoded, str) else None
    return parsed is None or parsed[0] < min_iterations
