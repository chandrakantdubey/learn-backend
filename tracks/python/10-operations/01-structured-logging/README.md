# Structured logging with redaction

Production logs are machine-read: one JSON object per line, with a stable set of fields. They must never contain secrets. Passwords, tokens and session cookies end up in logs because someone logged a whole request, so redact by key name before writing.

## Your task

- `redact(value)` returns a deep copy with the value of every sensitive key replaced by `"[REDACTED]"`. Keys match case-insensitively after removing `-` and `_`: `password`, `passwd`, `secret`, `token`, `accesstoken`, `refreshtoken`, `apikey`, `authorization`, `cookie`, `setcookie`, `creditcard`. Walk nested dicts and lists. Do not change the input. Also, in any string value, replace a bearer token (`Bearer ` followed by non-space characters) with `Bearer [REDACTED]`.
- `Logger(write, now, level="info", base=None)` where `write(line)` receives one string and `now()` returns a Unix time in seconds.
  - `log(level, message, /, **fields)` (the first two parameters are positional-only, so a field may be named `level`) writes one line of JSON (`json.dumps` with `sort_keys=True` and `separators=(",", ":")`) containing `ts`, `level`, `msg`, the `base` fields, and the (redacted) `fields`. Event fields win over `base` fields. The reserved names `ts`, `level` and `msg` cannot be overridden by fields.
  - Levels in order: `debug`, `info`, `warn`, `error`. Messages below the logger's level are dropped. An unknown level raises `ValueError`.
  - `child(**fields)` returns a new logger with the extra base fields, sharing `write` and `now`.

## Run

```bash
npm run py -- check 10.01
```

Background: [JavaScript version](../../../node/10-operations/01-structured-logging/README.md), [observability and SLOs](../../../../guides/observability-and-slos.md).
