# HTTP messages on the wire

HTTP/1.1 is text over a TCP connection. A framework hides it; knowing the bytes lets you debug proxies, read `curl -v` output and understand why a body is truncated or a header is ignored.

<!-- diagram:04-http/01-http-messages -->
*Figure: an HTTP/1.1 request is a request line, header lines, a blank line, then exactly `Content-Length` bytes of body. Bytes can arrive split at any point.*

```mermaid
flowchart TD
    A["Request line<br>POST /users?role=admin HTTP/1.1"] --> B["Headers, one per line<br>Host, Content-Type, Content-Length: 5"]
    B --> C["Blank line<br>CRLF CRLF ends the head"]
    C --> D{"Content-Length bytes<br>received yet?"}
    D -- "no" --> E["Wait for more data<br>(return nothing yet)"]
    E --> D
    D -- "yes" --> F["Body: hello<br>consumed = head + 5"]
    F --> G["Next pipelined request<br>starts at consumed"]
```
<!-- /diagram:04-http/01-http-messages -->

## A request and a response

```http
POST /orders?express=1&tag=a&tag=b HTTP/1.1\r\n
Host: shop.example\r\n
Content-Type: application/json\r\n
Content-Length: 15\r\n
\r\n
{"item":"book"}
```

```http
HTTP/1.1 201 Created\r\n
Content-Type: application/json\r\n
Content-Length: 11\r\n
\r\n
{"id":"o_1"}
```

## Concepts

- Lines end with CRLF (`\r\n`). A blank line ends the headers; everything after it is the body.
- Request line: `METHOD SP target SP HTTP-version`. The target is a path plus optional `?query`.
- Header names are case-insensitive. Repeated headers are equivalent to one header with values joined by `, ` (except `Set-Cookie`).
- Whitespace between the header name and the colon is forbidden (request smuggling risk) and the parser must reject it.
- `Content-Length` counts *bytes*, not characters. `"é"` is 1 character and 2 bytes in UTF-8.
- A missing `Content-Length` on a response means the connection must close to mark the end, or `Transfer-Encoding: chunked` is used.

## Your task

- `parseRequest(raw)` parses a full request string into `{ method, target, path, query, version, headers, body }`.
  - `headers`: lower-cased names; repeated names joined with `", "`.
  - `query`: object; a key that appears once is a string, repeated keys become an array in order.
  - `path` is the target without the query string; the path is not decoded.
  - Throw `HttpParseError` (provided) for: missing blank line, a malformed request line, a version other than `HTTP/1.1`, a header line without a colon, whitespace before the colon.
  - If `content-length` is present, `body` must be exactly that many bytes; fewer available throws `HttpParseError` with message containing `incomplete`. Without it, `body` is `''`.
- `formatResponse({ status, headers = {}, body = '' })` returns the response string with the correct reason phrase (200 OK, 201 Created, 204 No Content, 301 Moved Permanently, 304 Not Modified, 400 Bad Request, 401 Unauthorized, 403 Forbidden, 404 Not Found, 405 Method Not Allowed, 409 Conflict, 413 Content Too Large, 422 Unprocessable Content, 429 Too Many Requests, 500 Internal Server Error, 503 Service Unavailable). Your headers come first in the given order, then `Content-Length` computed in bytes. For 204 and 304 omit `Content-Length` and the body.

## Run

```bash
npm run check -- 04.01
```

## Going deeper

[Raw HTTP server guide](../../../../guides/node-http-server-guide.md), [HTTP and API contracts](../../../../guides/http-and-api-contracts.md).
