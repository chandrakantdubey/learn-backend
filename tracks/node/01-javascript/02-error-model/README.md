# An error model for services

A service has two audiences for a failure: the client, who needs a stable status and a safe message, and the operator, who needs the full cause. Mixing them either leaks internals (stack traces, SQL) or hides the information needed to debug.

## Concepts

- Expected failures (bad input, missing record, conflict) are modeled as error classes carrying an HTTP status and a stable machine-readable `code`.
- Unexpected failures (a bug, a dead database) are any other `Error`. Their message must never reach the client; the response is a generic 500.
- `new Error(msg, { cause })` chains the original error so logs keep the root cause.
- Check for classes with `instanceof`, not by comparing `err.name` strings.

```js
class AppError extends Error {
  constructor(code, status, message, options) {
    super(message, options);
    this.name = new.target.name;
    this.code = code;
    this.status = status;
  }
}
```

## Your task

In `exercise.mjs` implement:

- `AppError(code, status, message, options)` with fields `code`, `status`, `message`, and `cause` support.
- `NotFoundError(resource, id)`: status 404, code `not_found`, message `"<resource> <id> not found"`.
- `ValidationError(fields)`: status 400, code `validation_failed`, `fields` is an array of `{ path, message }`.
- `ConflictError(message)`: status 409, code `conflict`.
- `toErrorResponse(err)` returns `{ status, body }`. For an `AppError`: `body = { error: { code, message } }`, plus `fields` for a `ValidationError`. For anything else: status 500 and `{ error: { code: 'internal', message: 'Internal Server Error' } }`.

All subclasses must be `instanceof AppError` and `instanceof Error`, and `err.name` must be the class name.

## Run

```bash
npm run check -- 01.02
```

## Going deeper

[Node.js runtime guide](../../../../guides/node-runtime-guide.md).
