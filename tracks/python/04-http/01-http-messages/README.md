# HTTP/1.1 request parser

HTTP/1.1 is text over TCP. A request is a request line, headers, an empty line, then an optional body whose length comes from `Content-Length`. Data arrives in arbitrary chunks, so a parser must say "I need more bytes" without failing.

```text
POST /users?role=admin HTTP/1.1\r\n
Host: example.com\r\n
Content-Length: 5\r\n
\r\n
hello
```

## Your task

`parse_request(raw)` takes `bytes` and returns:

- `None` if the request is not complete yet: the blank line has not arrived, or fewer than `Content-Length` body bytes have.
- A dict `{"method", "target", "path", "query", "version", "headers", "body", "consumed"}` when complete. `body` is `bytes`. `consumed` is the number of bytes the request used, so a caller can parse pipelined requests from the remainder.
  - `target` is the raw request target (`/users?role=admin`), `path` is the part before `?`, and `query` is a dict of the first value for each key (`urllib.parse.parse_qsl`).
  - Header names are lower-cased. Values are stripped. A repeated header joins its values with `", "`.
- Raise `HttpParseError` when the request can never become valid: the request line does not have exactly three parts, the method is not upper-case letters, the version is not `HTTP/1.0` or `HTTP/1.1`, a header line has no colon, or `Content-Length` is not a non-negative integer.
- Lines end with `\r\n`. Decode the head as `latin-1`.

## Run

```bash
npm run py -- check 04.01
```

Background: [JavaScript version](../../../node/04-http/01-http-messages/README.md), [raw HTTP server guide](../../../../guides/node-http-server-guide.md).
