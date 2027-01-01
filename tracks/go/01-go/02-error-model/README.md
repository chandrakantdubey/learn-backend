# An error model

Go errors are values. A service needs two kinds: errors it expects and can explain to the client ("user 7 not found"), and everything else, which becomes a generic 500 and a log entry. Model the expected kinds as a type that carries a code and an HTTP status, wrap errors with context as they travel up, and translate them in one place with `errors.As`.

## Concepts

- `fmt.Errorf("load user: %w", err)` wraps an error. `errors.Is(err, target)` and `errors.As(err, &target)` look through the whole chain, so wrapping with context does not lose the original.
- A **sentinel** error (`var ErrNotFound = errors.New(...)`) is compared with `errors.Is`. A typed error (`*AppError`) carries data and is extracted with `errors.As`.
- Implement `Unwrap() error` on your type so a cause stays reachable.
- Never send the text of an unexpected error to the client. It can contain SQL, file paths or secrets.

## Your task

- `AppError{Code string, Status int, Message string, Fields []FieldError, Err error}` implements `error` (returning `Message`) and `Unwrap()` (returning `Err`).
- `ErrNotFound` is a sentinel. `NotFound(resource string, id any) error` returns an `*AppError` with status 404, code `not_found`, message `"<resource> <id> not found"`, and `Err: ErrNotFound`, so `errors.Is(err, ErrNotFound)` is true.
- `Validation(fields ...FieldError) error`: status 400, code `validation_failed`, message `"validation failed"`.
- `Conflict(message string) error`: status 409, code `conflict`.
- `ToErrorResponse(err error) (int, map[string]any)`: find an `*AppError` anywhere in the chain with `errors.As`. The body is `{"error": {"code", "message"}}`, plus `"fields"` (the `[]FieldError`) when there are fields. Any other error, including `nil` wrapped inside nothing, gives `500` and `{"error": {"code": "internal", "message": "Internal Server Error"}}`.

## Run

```bash
npm run go -- check 01.02
```

Background: [Node.js version](../../../node/01-javascript/02-error-model/README.md), [Working with errors in Go 1.13](https://go.dev/blog/go1.13-errors).
