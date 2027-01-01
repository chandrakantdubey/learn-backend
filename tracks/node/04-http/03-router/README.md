# A router

A router maps `(method, path)` to a handler and extracts path parameters. Express, Fastify and Hono all contain one. Building it exposes the real rules: priority between static and dynamic segments, 404 versus 405, and percent-decoding.

## Concepts

- A pattern like `/users/:id/orders/:orderId` is split into segments; `:name` captures one segment.
- Static segments beat parameters: with `/users/me` and `/users/:id` registered in either order, `GET /users/me` goes to the static route.
- Path parameters are percent-encoded in the URL: `/files/a%2Fb` carries the value `a/b` in one segment. Decode *after* splitting. A malformed escape (`%E0%A4%A`) is a client error (400), not a crash.
- If the path matches a route for another method, the answer is `405` with the allowed methods, not `404`.
- `HEAD` falls back to a `GET` handler.
- A trailing slash is ignored: `/users/` matches `/users`. Empty segments elsewhere (`//`) never match.

## Your task

`createRouter()` returns `{ add(method, pattern, handler), match(method, path) }`.

`match` returns one of:

- `{ handler, params }` on success (`params` is a plain object of decoded strings).
- `{ status: 404 }` when no pattern matches the path.
- `{ status: 405, allow: [...] }` when the path matches for other methods only. `allow` is sorted, unique, and includes `HEAD` whenever `GET` is allowed.
- `{ status: 400 }` when a segment captured by a parameter has invalid percent-encoding.

Methods are case-insensitive on input and stored upper-case. Registering the same method and pattern shape twice throws `Error`.

## Run

```bash
npm run check -- 04.03
```

## Going deeper

[Raw HTTP server guide](../../../../guides/node-http-server-guide.md), [HTTP and API contracts](../../../../guides/http-and-api-contracts.md).
