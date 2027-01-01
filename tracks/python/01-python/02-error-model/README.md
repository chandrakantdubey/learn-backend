# An error model

A service needs two kinds of errors: ones it expects and can explain to the client ("user 7 not found", "email is invalid"), and everything else, which must be logged and reported as a generic 500 without leaking internals. Model the expected ones as a small exception hierarchy with a stable machine-readable `code` and an HTTP `status`, and translate them in one place.

## Concepts

- Subclass `Exception`, never `BaseException` (that would catch `KeyboardInterrupt` and `SystemExit`).
- `raise NewError(...) from original` records the cause in `__cause__`. Logs then show both tracebacks, while the client sees only the new error.
- Catch specific exceptions. A bare `except:` or `except Exception:` deep in the code hides bugs. The one place that catches everything is the outermost request handler.
- Never put exception messages from unexpected errors in a response: they can contain SQL, file paths or secrets.

## Your task

- `AppError(code, status, message)`: an `Exception` with attributes `code`, `status` and `message`. `str(err)` is the message.
- `NotFoundError(resource, id)`: status 404, code `not_found`, message `"<resource> <id> not found"`.
- `ValidationError(fields)`: status 400, code `validation_failed`, message `"validation failed"`, and a `fields` attribute: a list of `{"path", "message"}`.
- `ConflictError(message)`: status 409, code `conflict`.
- `to_error_response(err)` returns `(status, body)`. For an `AppError` the body is `{"error": {"code", "message"}}`, plus `"fields"` inside `"error"` for a `ValidationError`. For any other exception, return `500` and `{"error": {"code": "internal", "message": "Internal Server Error"}}`.
- `wrap_not_found(resource, id, fn)` calls `fn()` and returns its result. If it raises `KeyError`, raise `NotFoundError(resource, id)` **from** the `KeyError`, so the cause is kept.

## Run

```bash
npm run py -- check 01.02
```

Background: [Node.js version](../../../node/01-javascript/02-error-model/README.md), [Python errors and exceptions](https://docs.python.org/3/tutorial/errors.html).
