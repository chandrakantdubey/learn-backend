# A raw HTTP server

Before a framework, there is the standard library server: `http.server.BaseHTTPRequestHandler` parses the request line and headers, and you decide everything else, including status codes, headers, the body and what `HEAD` means. Building one small server this way shows what frameworks do for you.

## Concepts

- The handler class has one method per verb: `do_GET`, `do_HEAD`, `do_POST`. An unimplemented verb answers `501` by default. You want `405` with an `Allow` header for known paths instead.
- `self.path` includes the query string. Split it with `urllib.parse.urlsplit` and `parse_qs`.
- Send the status with `send_response`, headers with `send_header`, then `end_headers()`, then write the body to `self.wfile`. Always send `Content-Length` so the client knows where the body ends.
- `HEAD` returns the same status and headers as `GET`, including `Content-Length`, but no body.
- Override `log_message` to keep test output quiet (or send logs to your logger).

## Your task

`make_handler()` returns a `BaseHTTPRequestHandler` subclass. All responses are JSON with `Content-Type: application/json` and a correct `Content-Length`.

| Request | Response |
|---|---|
| `GET /health` | `200 {"status": "ok"}` |
| `HEAD /health` | `200`, same headers as `GET`, empty body |
| `GET /echo?msg=hi` | `200 {"msg": "hi"}` |
| `GET /echo` without `msg` | `400 {"error": {"code": "missing_param", "message": "msg is required"}}` |
| known path, other method (`POST`, `PUT`, `DELETE`, `PATCH`) | `405`, `Allow` header, `{"error": {"code": "method_not_allowed", ...}}` |
| anything else | `404 {"error": {"code": "not_found", ...}}` |

`Allow` for `/health` is `GET, HEAD`. For `/echo` it is `GET`. The `message` of 405 and 404 errors can be any string.

## Run

```bash
npm run py -- check 04.02
```

Background: [Node.js version](../../../node/04-http/02-raw-server/README.md), [`http.server`](https://docs.python.org/3/library/http.server.html), [HTTP and API contracts](../../../../guides/http-and-api-contracts.md).
