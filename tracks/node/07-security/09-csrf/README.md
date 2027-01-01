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

All header names below are case-insensitive in HTTP. In Node.js the `headers` object has lower-case names, as in `req.headers`.

### `csrfToken(sessionId, secret)` and `verifyCsrfToken(sessionId, token, secret)`

- `csrfToken` returns the lowercase hex HMAC-SHA256 of `sessionId` keyed with `secret` (64 characters). It is deterministic.
- `verifyCsrfToken` returns `true` only when `token` is a string equal to `csrfToken(sessionId, secret)`. It returns `false` for a non-string, an empty string, a wrong length, a token for another session and a token made with another secret. Use a constant-time comparison, and never throw on bad input.

### `checkProvenance({ method, headers }, { allowedOrigins })`

Returns `{ ok, reason }`. `allowedOrigins` is a list of exact origins such as `'https://app.example.com'`. `method` may be any case.

| Situation | `ok` | `reason` |
|---|---|---|
| method is `GET`, `HEAD` or `OPTIONS` | `true` | `'safe_method'` |
| `sec-fetch-site` is `same-origin` or `none` | `true` | `'fetch_metadata'` |
| `sec-fetch-site` is present with any other value | `false` | `'cross_site'` |
| no `sec-fetch-site`, `origin` in the allowlist | `true` | `'origin'` |
| no `sec-fetch-site`, `origin` present but not in the allowlist (including `'null'`) | `false` | `'origin_not_allowed'` |
| no `sec-fetch-site` and no `origin`, `referer` parses to an origin in the allowlist | `true` | `'referer'` |
| no `sec-fetch-site` and no `origin`, `referer` present but unparseable, not `http:`/`https:`, or not allowed | `false` | `'referer_not_allowed'` |
| none of the three headers | `false` | `'no_provenance'` |

A present header decides the outcome: a bad `Origin` is not rescued by a good `Referer`, and a `cross-site` `Sec-Fetch-Site` is not rescued by a good `Origin`. An empty string counts as present. The origin derived from a `Referer` is the scheme and host (lower-case), plus the port only when it is not the default for the scheme (80 for `http`, 443 for `https`). The path, query and any user info are discarded. The allowlist is compared as exact strings.

### `csrfProtect(handler, { allowedOrigins, secret, getSessionId })`

Wraps a Node `(req, res)` handler and returns an `async (req, res)` handler.

1. Run `checkProvenance` on `req.method` and `req.headers`. On failure respond and do not call `handler`.
2. If `secret` is `undefined`, stop checking and call `handler`. Otherwise the token is required, even for requests with `Sec-Fetch-Site: same-origin`. Safe methods skip this step.
3. `sessionId = getSessionId(req)`. If it is not a non-empty string, reject with reason `'session_missing'`.
4. The submitted token is the `x-csrf-token` header if that header is present. Otherwise, if `content-type` starts with `application/x-www-form-urlencoded`, read the body (at most 64 KiB), parse it with `URLSearchParams`, and use the field `_csrf`. Store the body text in `req.body` so `handler` can read it again, because the stream is already consumed. If the body exceeds 64 KiB, respond `413` with `{"error":"body_too_large"}` without calling `handler`. Any other request has no token.
5. A missing token (or missing field) rejects with `'token_missing'`. A token that fails `verifyCsrfToken` rejects with `'token_invalid'`.
6. Otherwise call and await `handler(req, res)`.

A rejection is status `403`, header `Content-Type: application/json`, and the body `{"error":"csrf","reason":"<reason>"}`, where `<reason>` is the value from the table above or from steps 3 and 5.

## Run

```bash
npm run node -- check 07.09
```

## Going deeper

- The `GET` rule is part of the defense: a state-changing `GET` cannot be protected this way, and links from other sites carry `Sec-Fetch-Site: cross-site`.
- A token-only defense (no provenance check) still works. The provenance check is cheap and catches forgeries before any body is read. The token covers clients that send none of the three headers.
- Stretch: rotate the token per session with an expiry inside the HMAC input, or add a double-submit cookie variant and compare the trade-offs.

Other languages: [Python](../../../python/07-security/09-csrf/README.md), [Go](../../../go/07-security/09-csrf/README.md). Handbook part: [Security](../../../../curriculum/security/README.md). Related: [identity and authorization](../../../../guides/identity-and-authorization.md).
