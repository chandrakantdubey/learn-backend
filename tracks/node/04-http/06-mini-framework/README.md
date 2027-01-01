# Build a mini web framework

Combine the pieces: a router, middleware composition, body parsing and centralized error handling, on top of `node:http`. This is the structure of Express and Koa in about a hundred lines. After this lesson the [Express guide](../../../../guides/express-production-guide.md) reads as "the same ideas with more features".

## Request lifecycle

```text
http request
  -> build ctx { method, path, query, params, body, state }
  -> middleware chain (app.use)
       -> route dispatch (404 / 405 / handler)
  -> error handler (any thrown error)
  -> ensure a response was sent
```

## Your task

Implement `createApp()` returning `{ use, get, post, put, patch, delete: del, listen, handle, close }`:

- `app.use(async (ctx, next) => ...)` registers middleware in order. They run before routing.
- `app.get(pattern, handler)`, etc. register routes with `:param` segments. `handler(ctx)` may return a value: a returned object/array is sent as `200` JSON unless a response was already sent.
- `ctx` has: `req`, `res`, `method`, `path`, `query` (object of strings), `params`, `body` (parsed JSON for `POST/PUT/PATCH` with a JSON content type, else `undefined`), `state` (empty object for middleware use), and helpers `ctx.json(status, data)`, `ctx.text(status, string)`, `ctx.sent` (boolean).
- Unknown path: `404 {"error":{"code":"not_found",...}}`. Known path, wrong method: `405` with `Allow`. Bad percent-encoding in a param: `400`.
- Invalid JSON body: `400 {"error":{"code":"invalid_json",...}}`. Body over 1 MiB: `413`.
- Errors: if the error has a numeric `status` (400-599) and `expose !== false`, respond with that status and `{"error":{"code": err.code ?? "error","message": err.message}}`. Any other error is `500 {"error":{"code":"internal","message":"Internal Server Error"}}` and the error is passed to `app.onError(err, ctx)` if you set one (default: ignore). Never leak the message of unknown errors.
- `await app.listen(port = 0)` resolves with `{ port, url }`. `await app.close()` stops the server.
- `app.handle` is the `(req, res)` listener, so it can be passed to `http.createServer`.

## Run

```bash
npm run check -- 04.06
```

## Going deeper

[Raw HTTP server guide](../../../../guides/node-http-server-guide.md), [HTTP and API contracts](../../../../guides/http-and-api-contracts.md).
