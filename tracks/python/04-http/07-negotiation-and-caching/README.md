# ETags and conditional requests

Clients can ask "send the body only if it changed". The server labels each version with an **ETag**. The client repeats it in `If-None-Match`, and a match gets `304 Not Modified` with no body, saving bandwidth. `If-Modified-Since` does the same with a date.

<!-- diagram:04-http/07-negotiation-and-caching -->
*Figure: with an ETag, the second request sends the tag back. If the resource has not changed, the server answers 304 with no body and the client reuses its copy.*

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server
    C->>S: GET /report
    S-->>C: 200, ETag "a1b2", body (40 KB)
    Note over C: later
    C->>S: GET /report, If-None-Match "a1b2"
    alt unchanged
        S-->>C: 304 Not Modified, no body
    else changed
        S-->>C: 200, ETag "c3d4", new body
    end
```
<!-- /diagram:04-http/07-negotiation-and-caching -->

## Your task

- `make_etag(body)` takes `bytes` and returns a strong ETag: a double-quoted string of the first 16 hex characters of the SHA-256 of the body, like `"3a7bd3e2360a3d29"`.
- `format_http_date(unix_seconds)` returns an HTTP date such as `Sun, 06 Nov 1994 08:49:37 GMT`.
- `conditional_status(headers, etag, last_modified)` returns `304` or `200`. `headers` is a dict with lower-case names, `last_modified` is Unix seconds.
  - If `if-none-match` is present, decide only from it (ignore `if-modified-since`): `304` when it is `*` or when any comma-separated entry equals `etag` after removing a leading `W/` from both sides (weak comparison), otherwise `200`.
  - Otherwise, if `if-modified-since` parses as an HTTP date and `last_modified <= that date`, return `304`. An unparseable date gives `200`.
  - With neither header, return `200`.
  - HTTP dates have one-second resolution, so compare whole seconds.

## Run

```bash
npm run py -- check 04.07
```

Background: [JavaScript version](../../../node/04-http/07-negotiation-and-caching/README.md), [HTTP and API contracts](../../../../guides/http-and-api-contracts.md).
