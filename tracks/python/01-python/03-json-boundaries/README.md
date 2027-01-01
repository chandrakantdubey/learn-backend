# JSON at the boundaries

JSON is where your service meets the outside world, and Python's `json` module is more permissive than the JSON standard. By default `json.loads` accepts `NaN`, `Infinity` and duplicate keys (the last one silently wins), and `json.dumps` happily writes `NaN`, which other languages then refuse to parse. Be strict on input and on output.

## Concepts

- `json.loads(text, parse_constant=...)` is called for `NaN`, `Infinity` and `-Infinity`. Raise there to reject them.
- `object_pairs_hook` receives each object's key-value pairs in order, so you can detect duplicate keys, which attackers use to confuse two parsers that disagree on which value wins.
- `json.dumps(..., allow_nan=False)` raises instead of writing non-standard output. `sort_keys=True` and `separators=(",", ":")` give a **canonical** form: the same data always produces the same bytes, which is what you need before hashing or signing.
- Validate the shape: a request body that should be an object may arrive as a list, a string or `null`.

## Your task

- `safe_json_parse(text)` returns `{"ok": True, "value": v}` or `{"ok": False, "error": message}`. It never raises. It rejects `NaN`, `Infinity` and `-Infinity` (error `"invalid number"`) and duplicate keys at any depth (error `"duplicate key: <key>"`). Other parse failures use the message from the `JSONDecodeError`. Non-`str` input (`bytes` is allowed and decoded as UTF-8) gives error `"expected text"`.
- `parse_json_object(text)` is the same but also fails with `"expected a JSON object"` unless the value is a dict.
- `canonical_json(value)` returns compact JSON with sorted keys at every depth and no spaces, non-ASCII characters kept as they are (`ensure_ascii=False`). It raises `ValueError` for `NaN` or infinite floats.

## Run

```bash
npm run py -- check 01.03
```

Background: [Node.js version](../../../node/01-javascript/03-json-boundaries/README.md), [`json` module](https://docs.python.org/3/library/json.html).
