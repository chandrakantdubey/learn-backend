# Structured logging

`console.log("user 42 failed to pay")` is readable by a human and useless to a log pipeline. Production logs are one JSON object per line so tools can filter by field: `level=error AND route=/pay AND userId=42`.

## Concepts

- One event per line (NDJSON), written to **stdout**. The platform collects it; the app does not manage files.
- Stable field names: `level`, `time` (ISO 8601 UTC), `msg`, plus context. Put variable data in fields, not in the message string, so the same message groups together.
- **Levels** filter volume: `debug < info < warn < error`. A logger created at `warn` drops `info` and `debug` calls cheaply.
- **Child loggers** carry bindings (`requestId`, `userId`) so every line from one request is correlatable without repeating them at each call site.
- **Redaction**: passwords, tokens and authorization headers must never reach logs, including inside nested objects. Match keys case-insensitively.
- **Errors** do not survive `JSON.stringify` (`{}`), so serialize `name`, `message`, `stack` and `cause` explicitly.
- Logging must never throw or crash the process: circular references and `BigInt` must be handled.

## Your task

`createLogger({ write, now = () => new Date(), level = 'info', base = {}, redact = ['password', 'token', 'authorization', 'secret', 'cookie'] })` returns `{ debug, info, warn, error, child(bindings) }`.

- `logger.info(msg, fields = {})` calls `write(line)` with one JSON string (no trailing newline) containing, in order, `level`, `time` (`now().toISOString()`), `msg`, the `base` bindings, then `fields`. Later keys override earlier ones except `level`, `time` and `msg`, which cannot be overridden by fields.
- Calls below the configured level write nothing.
- `child(bindings)` returns a logger with the same settings and `base` extended by `bindings`.
- Redaction: any key (at any depth, in objects and arrays) whose lower-cased name is in `redact` becomes `"[REDACTED]"`.
- A field value that is an `Error` becomes `{ type, message, stack, cause? }` (cause serialized the same way recursively). This also applies to errors nested inside objects.
- Circular references become `"[Circular]"`; `BigInt` becomes a string. `write` must receive valid JSON even for hostile input; the logger never throws.

## Run

```bash
npm run check -- 10.01
```

## Going deeper

[Testing, observability and operations](../../../../guides/testing-observability-operations.md).
