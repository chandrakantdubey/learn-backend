# Reading a request body safely

A request body is untrusted bytes of unknown size. Reading "everything" lets one client send a 10 GB body and exhaust your memory. A safe body reader checks the media type, enforces a size limit before and while reading, and turns every failure into a clear client error.

<!-- diagram:04-http/04-request-body -->
*Figure: a safe body reader checks cheap things first and never reads more than the limit, so a huge or hostile body is rejected before it can use memory.*

```mermaid
flowchart TD
    A["Request arrives"] --> B{"Content-Type is<br>application/json?"}
    B -- "no" --> E415["415 unsupported_media_type"]
    B -- "yes" --> C{"Content-Length<br>above the limit?"}
    C -- "yes" --> E413a["413 payload_too_large<br>(body never read)"]
    C -- "no" --> D["Read at most limit + 1 bytes"]
    D --> F{"More than<br>limit bytes?"}
    F -- "yes" --> E413b["413 payload_too_large"]
    F -- "no" --> G{"Empty?"}
    G -- "yes" --> E400a["400 empty_body"]
    G -- "no" --> H{"Valid JSON?"}
    H -- "no" --> E400b["400 invalid_json"]
    H -- "yes" --> OK["Parsed value"]
```
<!-- /diagram:04-http/04-request-body -->

## Concepts

- Check `Content-Type` first. A JSON endpoint answers `415 Unsupported Media Type` for anything else. Parameters such as `; charset=utf-8` are allowed.
- If `Content-Length` is present and above the limit, reject with `413` **without reading the body**.
- `Content-Length` can be absent (chunked transfer) or wrong, so also stop reading after `limit + 1` bytes. Never call `read()` without a size.
- An empty body and invalid JSON are different problems, with different codes, and neither is a 500.
- Decode as UTF-8. Bytes that are not valid UTF-8 are invalid JSON for this purpose.

## Your task

`HttpError(status, code, message)` is provided. Implement `read_json_body(headers, stream, limit=1048576)` that returns the parsed JSON value or raises `HttpError`:

| Condition | status | code |
|---|---|---|
| `content-type` missing or its media type is not `application/json` (case-insensitive) | 415 | `unsupported_media_type` |
| `content-length` is not a non-negative integer | 400 | `invalid_content_length` |
| `content-length` above `limit` | 413 | `payload_too_large` |
| more than `limit` bytes arrive | 413 | `payload_too_large` |
| empty body (zero bytes, or only whitespace) | 400 | `empty_body` |
| invalid UTF-8 or invalid JSON | 400 | `invalid_json` |

`headers` is a dict with lower-case names. `stream` has `read(n)`. With a valid `content-length`, read exactly that many bytes (less if the stream ends). Without one, read at most `limit + 1` bytes.

## Run

```bash
npm run py -- check 04.04
```

Background: [Node.js version](../../../node/04-http/04-request-body/README.md), [HTTP and API contracts](../../../../guides/http-and-api-contracts.md).
