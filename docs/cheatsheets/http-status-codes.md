# HTTP status codes

Pick the code that says what happened at the protocol level, and put application detail in the body (see [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457.html)).

## 2xx success

| Code | Use |
|---|---|
| 200 OK | success with a body |
| 201 Created | a resource was created; send `Location` |
| 202 Accepted | work accepted, not finished (queued jobs) |
| 204 No Content | success, no body (`DELETE`, `PUT` without a representation) |
| 206 Partial Content | answer to a `Range` request |

## 3xx redirection and caching

| Code | Use |
|---|---|
| 301 / 308 | permanent redirect (`308` keeps the method) |
| 302 / 307 | temporary redirect (`307` keeps the method) |
| 303 See Other | after a `POST`, go `GET` this URL |
| 304 Not Modified | conditional `GET` matched `If-None-Match` / `If-Modified-Since`; no body |

## 4xx client errors

| Code | Use |
|---|---|
| 400 Bad Request | malformed syntax, invalid JSON, invalid parameters |
| 401 Unauthorized | no valid credentials (send `WWW-Authenticate`); really means "unauthenticated" |
| 403 Forbidden | authenticated, not allowed |
| 404 Not Found | no such resource, or hiding that it exists |
| 405 Method Not Allowed | send `Allow` |
| 406 Not Acceptable | cannot produce any `Accept`ed type |
| 408 Request Timeout | client too slow sending the request |
| 409 Conflict | conflicts with current state (duplicate, version mismatch) |
| 410 Gone | removed permanently |
| 412 Precondition Failed | `If-Match` / `If-Unmodified-Since` failed |
| 413 Content Too Large | body over the limit |
| 414 URI Too Long | |
| 415 Unsupported Media Type | wrong `Content-Type` |
| 422 Unprocessable Content | well-formed but semantically invalid |
| 428 Precondition Required | the server insists on `If-Match` |
| 429 Too Many Requests | rate limited; send `Retry-After` |
| 431 Request Header Fields Too Large | |

## 5xx server errors

| Code | Use |
|---|---|
| 500 Internal Server Error | unexpected failure; never leak details |
| 501 Not Implemented | method or feature unsupported |
| 502 Bad Gateway | the upstream returned garbage or refused the connection (proxies) |
| 503 Service Unavailable | overloaded or draining; send `Retry-After` |
| 504 Gateway Timeout | the upstream did not answer in time |

## Retry guidance

- Safe to retry automatically (idempotent methods): `408`, `429` (after `Retry-After`), `500`, `502`, `503`, `504`.
- Never retry a non-idempotent `POST` without an idempotency key ([lesson 05.04](../../tracks/node/05-api-design/04-idempotency)).
- Do not retry `400`, `401`, `403`, `404`, `409`, `422`: the same request fails the same way.
