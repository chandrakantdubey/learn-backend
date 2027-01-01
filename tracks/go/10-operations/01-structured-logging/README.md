# Structured logging with redaction

Production logs are machine-read: one JSON object per line, with a stable set of fields. They must never contain secrets. Passwords, tokens and session cookies end up in logs because someone logged a whole request, so redact by key name before writing.

<!-- diagram:10-operations/01-structured-logging -->
*Figure: a log call becomes one JSON line. Base fields from the request context are merged with the event's fields, secrets are redacted by key name, and reserved fields cannot be overwritten.*

```mermaid
flowchart LR
    A["log.info('login', user, password, headers)"] --> B{"level >= logger level?"}
    B -- "no" --> D["dropped"]
    B -- "yes" --> C["merge base fields<br>(service, request_id)"]
    C --> R["redact: password, token,<br>authorization, cookie ... -> [REDACTED]<br>Bearer xyz -> Bearer [REDACTED]"]
    R --> F["set ts, level, msg last"]
    F --> J["one JSON line to stdout"]
```
<!-- /diagram:10-operations/01-structured-logging -->

## Your task

- `Redact(v any) any` returns a deep copy where the value of every sensitive key is `"[REDACTED]"`. Keys match case-insensitively after removing `-` and `_`: `password`, `passwd`, `secret`, `token`, `accesstoken`, `refreshtoken`, `apikey`, `authorization`, `cookie`, `setcookie`, `creditcard`. Walk `map[string]any` and `[]any`. Do not change the input. In every string value, replace a bearer token (`Bearer ` followed by non-space characters) with `Bearer [REDACTED]`. Other values pass through unchanged.
- `NewLogger(write func(string), now func() int64, level string, base map[string]any) (*Logger, error)`. `write` receives one line. `now` returns Unix seconds. An unknown `level` is an error.
  - `Log(level, msg string, fields map[string]any) error` writes one line of JSON (`json.Marshal` of a map, so keys are sorted) with `ts`, `level`, `msg`, the `base` fields and the redacted `fields`. Event fields win over `base`. `ts`, `level` and `msg` cannot be overridden by fields.
  - Levels in order: `debug`, `info`, `warn`, `error`. Messages below the logger's level are dropped without error. An unknown level is an error.
  - `Child(fields map[string]any) *Logger` returns a logger with the extra base fields.

## Run

```bash
npm run go -- check 10.01
```

Background: [JavaScript version](../../../node/10-operations/01-structured-logging/README.md), [observability and SLOs](../../../../guides/observability-and-slos.md).
