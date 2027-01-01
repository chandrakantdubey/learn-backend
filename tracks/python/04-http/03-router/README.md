# Routing with path parameters

A router maps a method and a path to a handler and extracts values from the path. It must tell "no such path" (404) apart from "path exists but not for this method" (405), and a 405 response lists the allowed methods.

## Your task

`Router` with:

- `add(method, pattern, handler)`. Patterns are `/users/:id/posts/:post_id`. A segment starting with `:` captures one non-empty segment.
- `resolve(method, path)` returns a dict:
  - `{"status": 200, "handler": h, "params": {...}}` on a match. Captured values are percent-decoded (`%20` becomes a space).
  - `{"status": 405, "allow": [...]}` when the path matches some route but not for this method. `allow` is sorted and upper-case.
  - `{"status": 404}` otherwise.
- Methods are case-insensitive. A trailing slash is ignored (`/users/` equals `/users`). The query string (`?a=1`) is ignored.
- A literal segment beats a parameter: with `/users/me` and `/users/:id`, the path `/users/me` picks the literal route.

## Run

```bash
npm run py -- check 04.03
```

Concept background: [HTTP and API contracts](../../../../guides/http-and-api-contracts.md), [JavaScript version](../../../node/04-http/03-router/README.md).
