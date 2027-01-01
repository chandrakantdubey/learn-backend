import base64
import json


def encode_cursor(last_id):
    raw = json.dumps({"id": last_id}, separators=(",", ":")).encode()
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def decode_cursor(cursor):
    try:
        data = json.loads(base64.urlsafe_b64decode(cursor + "=" * (-len(cursor) % 4)))
        value = data["id"]
    except Exception:
        raise ValueError("invalid cursor")
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError("invalid cursor")
    return value


def paginate(items, limit=20, cursor=None):
    limit = max(1, min(100, limit))
    after = decode_cursor(cursor) if cursor is not None else None
    rest = [i for i in items if after is None or i["id"] > after]
    page = rest[:limit]
    has_more = len(rest) > limit
    return {"items": page, "next_cursor": encode_cursor(page[-1]["id"]) if has_more else None}
