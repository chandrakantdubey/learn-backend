# Reading a request body safely

`req` is a `Readable` stream. The body arrives in chunks, possibly slowly, possibly endlessly. A handler that does `body += chunk` until `end` lets any client exhaust your memory.

## Concepts

- Check `Content-Type` before reading: a JSON endpoint answers `415 Unsupported Media Type` to anything else. Ignore parameters and case (`application/json; charset=utf-8`, `Application/JSON`).
- Enforce a byte limit. Reject up front if `Content-Length` exceeds it (`413`), and also count bytes while streaming because a client can lie or use chunked encoding.
- Accumulate `Buffer`s and decode once at the end (see lesson 03.03 on split characters).
- Malformed JSON is a `400`. An empty body where JSON is required is also a `400`.
- When you reject early, stop reading. Throw and let the caller send the error response; the socket is closed after the response if the unread body is large.

## Your task

`HttpError(status, code, message)` is provided. Implement `readJsonBody(req, { limit = 1048576 })` returning the parsed JSON value or throwing `HttpError`:

| Condition | status | code |
|---|---|---|
| `Content-Type` not `application/json` | 415 | `unsupported_media_type` |
| `Content-Length` header above `limit` | 413 | `payload_too_large` |
| streamed bytes exceed `limit` | 413 | `payload_too_large` |
| empty body | 400 | `empty_body` |
| invalid JSON | 400 | `invalid_json` |

## Run

```bash
npm run check -- 04.04
```

## Going deeper

[Raw HTTP server guide](../../../../guides/node-http-server-guide.md), [HTTP and API contracts](../../../../guides/http-and-api-contracts.md).
