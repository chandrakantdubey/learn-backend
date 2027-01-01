# A JSON HTTP API with `net/http`

In Go an HTTP service is an `http.Handler`: a value with `ServeHTTP(w, r)`. Because it is just an interface, you can test it with `httptest.NewRecorder()` and `httptest.NewRequest()` without opening a socket.

## Your task

`NewHandler() http.Handler` returns a handler for a small notes API with an in-memory store (safe for concurrent requests). Every response has `Content-Type: application/json` and a JSON body.

| Request | Response |
|---|---|
| `POST /notes` | `201`, `Location: /notes/<id>`, body is the note |
| `GET /notes/<id>` | `200` with the note |
| `GET /notes` | `200` with `{"items": [notes in creation order]}` (always an array, never `null`) |

A note is `{"id": "1", "title": "...", "body": "..."}`. Ids are strings `"1"`, `"2"`, ... in creation order.

Checks for `POST /notes`, in this order:

1. `Content-Type` must start with `application/json` (a `; charset=utf-8` suffix is fine), otherwise `415` `{"error":{"code":"unsupported_media_type"}}`.
2. The body is at most 4096 bytes. Wrap it with `http.MaxBytesReader` (or read at most 4097 bytes): a larger body gives `413` `{"error":{"code":"payload_too_large"}}`.
3. The body must be a JSON object, otherwise `400` `{"error":{"code":"invalid_json"}}`.
4. Validation gives `422` `{"error":{"code":"validation_failed","details":{field: code}}}`: `title` is required (`"required"` when missing or blank after trimming, `"invalid"` when not a string, `"too_long"` above 100 characters). `body` is optional with default `""` (`"invalid"` when not a string, `"too_long"` above 1000). Titles are stored trimmed.

Other responses: an unknown path or id is `404` `{"error":{"code":"not_found"}}`. A known path with the wrong method is `405` `{"error":{"code":"method_not_allowed"}}` with an `Allow` header (`GET, POST` for `/notes`, `GET` for `/notes/<id>`). Do not use `http.ServeMux`'s built-in 404/405, which answer in plain text: route by hand in `ServeHTTP`.

## Run

```bash
npm run go -- check 04.06
```

Background: [JavaScript version](../../../node/04-http/06-mini-framework/README.md), [HTTP and API contracts](../../../../guides/http-and-api-contracts.md).
