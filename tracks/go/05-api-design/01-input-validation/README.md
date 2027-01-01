# Input validation

Validate at the trust boundary and return every problem at once, with a stable machine-readable code per field, so clients can show all errors in one round trip.

## Your task

`Validate(schema map[string]Rule, data map[string]any) Outcome`. `Outcome` has `OK bool`, `Value map[string]any` and `Errors map[string]string`.

A `Rule` has `Type` (`"string"`, `"int"`, `"bool"`), `Required`, `Default any` (nil means none), and optional limits `Min`, `Max`, `MinLength`, `MaxLength` as `*int` (nil means unchecked).

- Unknown fields in `data` are dropped.
- A missing or `nil` field uses `Default` if set. Otherwise a required field gives error `"required"`, and an optional one is left out.
- A wrong Go type gives `"type"`. For `"int"` accept Go `int` only.
- Then the first failing check gives `"min"`, `"max"`, `"min_length"` or `"max_length"`.
- Strings are trimmed (`strings.TrimSpace`) before the length checks and stored trimmed. Count runes, not bytes.
- When any error exists, `OK` is false and `Value` is an empty, non-nil map.

## Run

```bash
npm run go -- check 05.01
```

Background: [HTTP and API contracts](../../../../guides/http-and-api-contracts.md).
