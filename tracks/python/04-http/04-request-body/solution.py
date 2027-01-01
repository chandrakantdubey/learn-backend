import json


class HttpError(Exception):
    def __init__(self, status, code, message=""):
        super().__init__(message or code)
        self.status = status
        self.code = code
        self.message = message or code


def read_json_body(headers, stream, limit=1048576):
    media_type = headers.get("content-type", "").split(";", 1)[0].strip().lower()
    if media_type != "application/json":
        raise HttpError(415, "unsupported_media_type", "expected application/json")
    declared = headers.get("content-length")
    if declared is not None:
        if not declared.strip().isdigit():
            raise HttpError(400, "invalid_content_length")
        length = int(declared)
        if length > limit:
            raise HttpError(413, "payload_too_large", f"body exceeds {limit} bytes")
        raw = stream.read(length)
    else:
        raw = stream.read(limit + 1)
    if len(raw) > limit:
        raise HttpError(413, "payload_too_large", f"body exceeds {limit} bytes")
    if not raw.strip():
        raise HttpError(400, "empty_body", "request body is empty")
    try:
        return json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, ValueError):
        raise HttpError(400, "invalid_json", "request body is not valid JSON") from None
