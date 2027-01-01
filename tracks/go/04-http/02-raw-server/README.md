# A raw HTTP server

Go's `net/http` is production-grade on its own, with no framework. An `http.Handler` receives a `ResponseWriter` and a `*Request` and decides everything: status, headers, body, and what `HEAD` means. Writing one small server by hand shows the rules that routers and frameworks automate.

## Concepts

- Headers must be set **before** `WriteHeader` (or the first `Write`). After that, changes are ignored.
- Set `Content-Length` yourself when you know it, so clients and proxies can reuse the connection.
- For `HEAD`, send the same status and headers as `GET` but no body. `net/http` discards a body written in response to `HEAD`, but computing it is still wasted work.
- `r.URL.Query().Get("msg")` reads a query parameter. Distinguish "absent" from "empty" with `r.URL.Query().Has`.
- `405 Method Not Allowed` must include an `Allow` header listing the methods that work.

## Your task

`NewServer() http.Handler` serves these routes. All responses are JSON with `Content-Type: application/json` and a correct `Content-Length`.

| Request | Response |
|---|---|
| `GET /health` | `200 {"status":"ok"}` |
| `HEAD /health` | `200`, same `Content-Type` and `Content-Length` as `GET`, empty body |
| `GET /echo?msg=hi` | `200 {"msg":"hi"}` |
| `GET /echo` without `msg` | `400 {"error":{"code":"missing_param","message":"msg is required"}}` |
| known path, other method | `405`, `Allow` header, `{"error":{"code":"method_not_allowed",...}}` |
| anything else | `404 {"error":{"code":"not_found",...}}` |

`Allow` for `/health` is `GET, HEAD`. For `/echo` it is `GET`. Route by hand: `http.ServeMux`'s built-in 404 and 405 answers are plain text.

## Run

```bash
npm run go -- check 04.02
```

Background: [Node.js version](../../../node/04-http/02-raw-server/README.md), [`net/http`](https://pkg.go.dev/net/http), [HTTP and API contracts](../../../../guides/http-and-api-contracts.md).
