# Input validation

Validate at the trust boundary and return every problem at once, with a stable machine-readable code per field, so clients can show all errors in one round trip.

## Your task

`validate(schema, data)` returns `{"ok": bool, "value": {...}, "errors": {...}}`.

`schema` maps field names to rules: `type` (`"string"`, `"int"`, `"bool"`), `required` (default `False`), `default`, `min` / `max` (ints), `min_length` / `max_length` (strings).

- Unknown fields in `data` are dropped from `value`.
- A missing field that has a `default` uses it. A missing required field gives error `"required"`. A missing optional field with no default is left out.
- Wrong type gives `"type"`. Remember `True` is an `int` in Python: reject booleans for `"int"`.
- Then range checks: `"min"`, `"max"`, `"min_length"`, `"max_length"`. Only the first failing check per field is reported.
- `errors` is `{field: code}`. When `ok` is `False`, `value` is `{}`.
- Strings are trimmed before the length checks and stored trimmed.

## Run

```bash
npm run py -- check 05.01
```

Background: [HTTP and API contracts](../../../../guides/http-and-api-contracts.md).
