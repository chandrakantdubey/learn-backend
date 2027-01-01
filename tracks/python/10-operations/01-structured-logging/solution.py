import json
import re

SENSITIVE = {
    "password", "passwd", "secret", "token", "accesstoken", "refreshtoken",
    "apikey", "authorization", "cookie", "setcookie", "creditcard",
}
LEVELS = {"debug": 10, "info": 20, "warn": 30, "error": 40}
BEARER = re.compile(r"Bearer\s+\S+")


def redact(value):
    if isinstance(value, dict):
        out = {}
        for key, item in value.items():
            normalized = str(key).lower().replace("-", "").replace("_", "")
            out[key] = "[REDACTED]" if normalized in SENSITIVE else redact(item)
        return out
    if isinstance(value, (list, tuple)):
        return [redact(item) for item in value]
    if isinstance(value, str):
        return BEARER.sub("Bearer [REDACTED]", value)
    return value


class Logger:
    def __init__(self, write, now, level="info", base=None):
        if level not in LEVELS:
            raise ValueError(level)
        self._write = write
        self._now = now
        self._level = level
        self._base = dict(base or {})

    def log(self, level, message, /, **fields):
        if level not in LEVELS:
            raise ValueError(level)
        if LEVELS[level] < LEVELS[self._level]:
            return
        record = redact({**self._base, **fields})
        record.update({"ts": self._now(), "level": level, "msg": redact(message)})
        self._write(json.dumps(record, sort_keys=True, separators=(",", ":")))

    def child(self, **fields):
        return Logger(self._write, self._now, self._level, {**self._base, **fields})
