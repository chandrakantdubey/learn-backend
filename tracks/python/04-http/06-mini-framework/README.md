# A JSON HTTP API as a WSGI app

Python's standard way to connect a web application to a server is **WSGI**: the application is a callable `app(environ, start_response)` that returns an iterable of `bytes`. No framework or socket is needed to test it: call it directly with a hand-made `environ`. This is how Flask, Django and others work underneath.

## Your task

`make_app()` returns a WSGI app for a small notes API with an in-memory store. Every response has `Content-Type: application/json` and a JSON body.

| Request | Response |
|---|---|
| `POST /notes` | `201`, `Location: /notes/<id>`, body is the note |
| `GET /notes/<id>` | `200` with the note |
| `GET /notes` | `200` with `{"items": [notes in creation order]}` |

A note is `{"id": "1", "title": str, "body": str}`. Ids are strings `"1"`, `"2"`, ... in creation order.

Checks for `POST /notes`, in this order:

1. `Content-Type` must start with `application/json` (a `; charset=utf-8` suffix is fine), otherwise `415` `{"error": {"code": "unsupported_media_type"}}`.
2. The body is at most 4096 bytes: a `CONTENT_LENGTH` above that, or a body that turns out longer, gives `413` `{"error": {"code": "payload_too_large"}}`. Never read more than 4097 bytes.
3. The body must parse as a JSON object, otherwise `400` `{"error": {"code": "invalid_json"}}`.
4. Validation gives `422` `{"error": {"code": "validation_failed", "details": {field: code}}}`: `title` is required (`"required"` when missing or blank after trimming, `"invalid"` when not a string, `"too_long"` above 100 characters) and `body` is optional with default `""` (`"invalid"` when not a string, `"too_long"` above 1000). Titles are stored trimmed.

Other responses: an unknown path or id is `404` `{"error": {"code": "not_found"}}`. A known path with the wrong method is `405` `{"error": {"code": "method_not_allowed"}}` with an `Allow` header listing the methods (`GET, POST` for `/notes`, `GET` for `/notes/<id>`). Status lines look like `"201 Created"`.

## Run

```bash
npm run py -- check 04.06
```

Background: [JavaScript version](../../../node/04-http/06-mini-framework/README.md), [HTTP and API contracts](../../../../guides/http-and-api-contracts.md).
