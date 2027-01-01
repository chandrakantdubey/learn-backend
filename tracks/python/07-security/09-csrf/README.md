# CSRF protection middleware

A cookie is attached by the browser to every request for its site, including requests triggered by a page on another site. If `https://evil.example` serves a hidden form that POSTs to `https://bank.example/transfer`, the browser sends the victim's session cookie along and the server cannot tell the request from a real one. This is cross-site request forgery (CSRF). Lesson [07.06](../06-cors-csrf-headers/README.md) introduced the idea with a one-function predicate, and [07.02](../02-cookies-and-sessions/README.md) covered `SameSite`. This lesson builds the whole defense as middleware: a request **provenance** check (where did the browser say this request came from) and a **synchronizer token** bound to the session.

## Concepts

- **Safe methods** (`GET`, `HEAD`, `OPTIONS`) must not change state, so they are not checked. Every other method is checked.
- **Fetch metadata.** Browsers add `Sec-Fetch-Site` to every request, and page scripts cannot change it. `same-origin` means the page and the server share an origin. `none` means the user typed the URL or used a bookmark. `same-site` (a sibling subdomain, which may be compromised) and `cross-site` are rejected.
- **`Origin`.** Sent on cross-origin requests and on all non-`GET` requests in current browsers. It is `scheme://host[:port]` with no path. Privacy-sensitive contexts send the literal string `null`, and an attacker can also cause it (sandboxed iframes), so `null` is never allowed. Compare by exact string against an allowlist.
- **`Referer`.** A full URL. Older browsers and some clients send it instead of `Origin`. Parse it, reduce it to an origin and compare that. A prefix check is wrong: `https://app.example.com.evil.com/` and `https://app.example.com@evil.com/` both start with the allowed host.
- **Synchronizer token.** A secret value the server ties to the session and the page sends back in a header or a hidden form field. Here the token is `HMAC-SHA256(secret, sessionId)` in lowercase hex, so the server stores nothing: it recomputes the value for the session on each request. An attacker's page cannot read it (same-origin policy) and cannot guess it. Compare in constant time.

*Order of checks for an unsafe request:* fetch metadata, else `Origin`, else `Referer`, else reject. Then, if tokens are enabled, the token check.

## Your task

Header names are case-insensitive in HTTP. The `headers` dicts you receive have lower-case keys (`sec-fetch-site`, `origin`, `referer`).

### `csrf_token(session_id, secret)` and `verify_csrf_token(session_id, token, secret)`

- `csrf_token` returns the lowercase hex HMAC-SHA256 of `session_id` keyed with `secret` (both `str`, encoded as UTF-8), 64 characters. It is deterministic.
- `verify_csrf_token` returns `True` only when `token` is a `str` equal to `csrf_token(session_id, secret)`. It returns `False` for a non-string, an empty string, a wrong length, a token for another session and a token made with another secret. Use `hmac.compare_digest` on bytes, and never raise on bad input (a non-ASCII `str` compared as `str` would raise `TypeError`).

### `check_provenance(method, headers, allowed_origins)`

Returns a tuple `(ok, reason)`. `allowed_origins` is a list of exact origins such as `"https://app.example.com"`. `method` may be any case.

| Situation | `ok` | `reason` |
|---|---|---|
| method is `GET`, `HEAD` or `OPTIONS` | `True` | `"safe_method"` |
| `sec-fetch-site` is `same-origin` or `none` | `True` | `"fetch_metadata"` |
| `sec-fetch-site` is present with any other value | `False` | `"cross_site"` |
| no `sec-fetch-site`, `origin` in the allowlist | `True` | `"origin"` |
| no `sec-fetch-site`, `origin` present but not in the allowlist (including `"null"`) | `False` | `"origin_not_allowed"` |
| no `sec-fetch-site` and no `origin`, `referer` parses to an origin in the allowlist | `True` | `"referer"` |
| no `sec-fetch-site` and no `origin`, `referer` present but unparseable, not `http:`/`https:`, or not allowed | `False` | `"referer_not_allowed"` |
| none of the three headers | `False` | `"no_provenance"` |

A present header decides the outcome: a bad `Origin` is not rescued by a good `Referer`, and a `cross-site` `Sec-Fetch-Site` is not rescued by a good `Origin`. An empty string counts as present. The origin derived from a `Referer` is the scheme and host (lower-case), plus the port only when it is not the default for the scheme (80 for `http`, 443 for `https`). The path, query and any user info are discarded. The allowlist is compared as exact strings.

### `csrf_protect(app, allowed_origins, secret=None, get_session_id=None)`

Wraps a WSGI application and returns a WSGI application. `get_session_id(environ)` returns the session id as a `str` or `None`. Request headers are in `environ` as `HTTP_SEC_FETCH_SITE`, `HTTP_ORIGIN`, `HTTP_REFERER`, `HTTP_X_CSRF_TOKEN` and so on, and `CONTENT_TYPE` for the content type. Convert them to the lower-case dict that `check_provenance` takes.

1. Run `check_provenance` on `environ["REQUEST_METHOD"]` and the request headers. On failure respond and do not call `app`.
2. If `secret` is `None`, stop checking and call `app`. Otherwise the token is required, even for requests with `Sec-Fetch-Site: same-origin`. Safe methods skip this step.
3. `session_id = get_session_id(environ)`. If it is not a non-empty `str`, reject with reason `"session_missing"`.
4. The submitted token is the `X-CSRF-Token` header if that header is present. Otherwise, if `CONTENT_TYPE` starts with `application/x-www-form-urlencoded`, read the body from `environ["wsgi.input"]` (`CONTENT_LENGTH` bytes, at most 64 KiB), parse it with `urllib.parse.parse_qs(..., keep_blank_values=True)` and use the first `_csrf` value. Put a `io.BytesIO` of the same bytes back in `environ["wsgi.input"]` (and keep `CONTENT_LENGTH`) so `app` can read the body again. If `CONTENT_LENGTH` is missing, not a non-negative integer, or over 64 KiB, respond `413 Payload Too Large` with `{"error":"body_too_large"}` without calling `app` (do not read the input). Any other request has no token.
5. A missing token (or missing field) rejects with `"token_missing"`. A token that fails `verifyCsrfToken` rejects with `"token_invalid"`.
6. Otherwise return `app(environ, start_response)`.

A rejection calls `start_response("403 Forbidden", [("Content-Type", "application/json")])` and returns the body as a list with one `bytes` item, `{"error":"csrf","reason":"<reason>"}` (compact JSON, no spaces), where `<reason>` is the value from the table above or from steps 3 and 5.

## Run

```bash
npm run py -- check 07.09
```

## Going deeper

- The `GET` rule is part of the defense: a state-changing `GET` cannot be protected this way, and links from other sites carry `Sec-Fetch-Site: cross-site`.
- A token-only defense (no provenance check) still works. The provenance check is cheap and catches forgeries before any body is read. The token covers clients that send none of the three headers.
- Stretch: rotate the token per session with an expiry inside the HMAC input, or add a double-submit cookie variant and compare the trade-offs.

Other languages: [Node.js](../../../node/07-security/09-csrf/README.md), [Go](../../../go/07-security/09-csrf/README.md). Handbook part: [Security](../../../../curriculum/security/README.md). Related: [identity and authorization](../../../../guides/identity-and-authorization.md).
