# Reading a request body safely

A request body is untrusted bytes of unknown size. `io.ReadAll(r.Body)` with no limit lets one client send a 10 GB body and exhaust your memory. A safe body reader checks the media type, enforces a size limit before and while reading, and turns every failure into a clear client error.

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

- `mime.ParseMediaType` splits `application/json; charset=utf-8` into the media type and parameters.
- `r.ContentLength` is `-1` when unknown (chunked). If it is known and above the limit, reject with `413` without reading.
- `http.MaxBytesReader(w, r.Body, limit)` stops reading after `limit` bytes and returns a `*http.MaxBytesError`. Check it with `errors.As`.
- Decode into `dst` with `json.NewDecoder`. An empty body is a different error from invalid JSON, and neither is a 500.
- Reject trailing data after the JSON value, so `{"a":1}{"a":2}` does not pass silently.

## Your task

`HTTPError{Status int, Code string}` is provided. Implement `ReadJSONBody(w http.ResponseWriter, r *http.Request, limit int64, dst any) error` that decodes the body into `dst` or returns an `*HTTPError`:

| Condition | Status | Code |
|---|---|---|
| `Content-Type` missing, unparseable, or its media type is not `application/json` | 415 | `unsupported_media_type` |
| `r.ContentLength` above `limit` | 413 | `payload_too_large` |
| more than `limit` bytes arrive | 413 | `payload_too_large` |
| empty body (zero bytes or only whitespace) | 400 | `empty_body` |
| invalid JSON, a type mismatch, or trailing data | 400 | `invalid_json` |

## Run

```bash
npm run go -- check 04.04
```

Background: [Node.js version](../../../node/04-http/04-request-body/README.md), [HTTP and API contracts](../../../../guides/http-and-api-contracts.md).
