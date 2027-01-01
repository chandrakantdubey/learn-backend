import json


class _Reject(ValueError):
    pass


def _no_constants(name):
    raise _Reject("invalid number")


def _no_duplicates(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise _Reject(f"duplicate key: {key}")
        result[key] = value
    return result


def safe_json_parse(text):
    if isinstance(text, bytes):
        try:
            text = text.decode("utf-8")
        except UnicodeDecodeError:
            return {"ok": False, "error": "invalid utf-8"}
    if not isinstance(text, str):
        return {"ok": False, "error": "expected text"}
    try:
        value = json.loads(text, parse_constant=_no_constants, object_pairs_hook=_no_duplicates)
    except _Reject as error:
        return {"ok": False, "error": str(error)}
    except json.JSONDecodeError as error:
        return {"ok": False, "error": error.msg}
    return {"ok": True, "value": value}


def parse_json_object(text):
    result = safe_json_parse(text)
    if result["ok"] and not isinstance(result["value"], dict):
        return {"ok": False, "error": "expected a JSON object"}
    return result


def canonical_json(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
