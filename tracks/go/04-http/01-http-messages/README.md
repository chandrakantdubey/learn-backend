# HTTP/1.1 request parser

HTTP/1.1 is text over TCP. A request is a request line, headers, an empty line, then an optional body whose length comes from `Content-Length`. Data arrives in arbitrary chunks, so a parser must say "I need more bytes" without failing.

```text
POST /users?role=admin HTTP/1.1\r\n
Host: example.com\r\n
Content-Length: 5\r\n
\r\n
hello
```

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

## Your task

`ParseRequest(raw []byte) (*Request, error)`:

- Returns `nil, nil` when the request is not complete yet: the blank line has not arrived, or fewer than `Content-Length` body bytes have.
- Returns a `*Request` when complete:

```go
type Request struct {
	Method, Target, Path, Version string
	Query    map[string]string // first value per key
	Headers  map[string]string // lower-case names
	Body     []byte
	Consumed int // bytes used, so a caller can parse pipelined requests from the rest
}
```

  - `Target` is the raw target (`/users?role=admin`), `Path` the part before `?`. Use `net/url.ParseQuery` and keep the first value of each key. `Query` is non-nil even when empty.
  - Header names are lower-cased and values trimmed. A repeated header joins its values with `", "`.
- Returns `ErrMalformed` when the request can never become valid: the request line does not have exactly three space-separated parts, the method is not upper-case ASCII letters, the version is not `HTTP/1.0` or `HTTP/1.1`, a header line has no colon, or `Content-Length` is not a non-negative integer.
- Lines end with `\r\n`.

## Run

```bash
npm run go -- check 04.01
```

Background: [JavaScript version](../../../node/04-http/01-http-messages/README.md), [raw HTTP server guide](../../../../guides/node-http-server-guide.md).
