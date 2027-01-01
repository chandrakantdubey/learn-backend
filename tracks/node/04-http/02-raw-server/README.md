# A server with `node:http`

Before frameworks: a function `(req, res) => void` called for each request. Everything Express does is built on this.

## Concepts

- `http.createServer(handler)` returns a `Server`. `server.listen(0)` picks a free port (read it from `server.address().port`), which is what tests do.
- `req.method`, `req.url` (path + query, not a full URL), `req.headers` (lower-cased keys).
- Parse the URL with `new URL(req.url, 'http://localhost')`.
- Respond with `res.writeHead(status, headers)` then `res.end(body)`. Every code path must end the response exactly once, or the client hangs.
- Set `Content-Type` explicitly. For JSON use `application/json; charset=utf-8`.
- `HEAD` is `GET` without a body; the headers (including `Content-Length`) stay the same.
- `405 Method Not Allowed` must include an `Allow` header listing the permitted methods.

```js
import http from 'node:http';
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('hello');
});
server.listen(3000);
```

## Your task

`createApp()` returns an `http.Server` (not yet listening) with these routes. All responses, including errors, are JSON.

| Request | Response |
|---|---|
| `GET /health` | `200 {"status":"ok"}` |
| `HEAD /health` | `200`, same headers as GET, empty body |
| `GET /echo?msg=hi` | `200 {"msg":"hi"}` |
| `GET /echo` (no `msg`) | `400 {"error":{"code":"missing_param","message":"msg is required"}}` |
| known path, other method | `405`, `Allow` header, `{"error":{"code":"method_not_allowed",...}}` |
| anything else | `404 {"error":{"code":"not_found",...}}` |

`Allow` for `/health` is `GET, HEAD`; for `/echo` it is `GET`.

## Run

```bash
npm run check -- 04.02
```

## Going deeper

[Raw HTTP server guide](../../../../guides/node-http-server-guide.md), [HTTP and API contracts](../../../../guides/http-and-api-contracts.md).
