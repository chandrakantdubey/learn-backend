# CORS, CSRF and security headers

Browsers enforce the **same-origin policy**: a page on `https://a.example` cannot read responses from `https://api.b.example` unless the API opts in with CORS headers. CORS controls who may *read* cross-origin responses. It does not authenticate anyone, and it does not stop a cross-site form POST from being *sent*. That is what CSRF defenses are for.

<!-- diagram:07-security/06-cors-csrf-headers -->
*Figure: for a cross-origin JSON request the browser first sends a preflight. Only if the server allows the origin, method and headers does the browser send the real request and expose the response.*

```mermaid
sequenceDiagram
    participant P as Page on app.example.com
    participant B as Browser
    participant A as API on api.example.com
    P->>B: fetch PUT /items, JSON body
    B->>A: OPTIONS /items, Origin, Access-Control-Request-Method: PUT
    A-->>B: 204, Access-Control-Allow-Origin: https://app.example.com, Allow-Methods, Allow-Headers, Max-Age
    B->>A: PUT /items, Origin: https://app.example.com
    A-->>B: 200, Access-Control-Allow-Origin, Vary: Origin
    B-->>P: response readable
    Note over B,A: an origin that is not allowed gets no<br>Allow-Origin header and the page cannot read the response
```
<!-- /diagram:07-security/06-cors-csrf-headers -->

## CORS

- An *origin* is scheme + host + port. `https://a.example` and `https://a.example:8443` differ.
- "Simple" requests are sent immediately. Anything else (JSON `Content-Type`, custom headers, `PUT/DELETE`) triggers a **preflight**: an `OPTIONS` request with `Origin`, `Access-Control-Request-Method` and `Access-Control-Request-Headers`. Answer with the allowed method/headers; the browser then sends the real request.
- Response header `Access-Control-Allow-Origin` echoes one allowed origin. `*` cannot be combined with credentials (cookies). Never reflect an arbitrary `Origin` blindly.
- When the response depends on `Origin`, add `Vary: Origin` so caches do not serve one origin's response to another.

## CSRF

If authentication is a cookie, a malicious site can make the victim's browser send a request that carries it. Defenses: `SameSite=Lax/Strict` cookies, checking `Sec-Fetch-Site` (set by browsers, cannot be forged by page scripts), checking `Origin`, and CSRF tokens. Only state-changing methods need it; `GET` must not change state.

## Security headers (API defaults)

`X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cross-Origin-Resource-Policy: same-origin`, `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`, `X-Frame-Options: DENY`, and on HTTPS `Strict-Transport-Security`.

## Your task

- `build_cors_headers(request, config)` where `request` is a dict with optional `"origin"` and `"method"`, and `config` has `"allowed_origins"` (required) and optional `"allow_credentials"` (default `False`), `"allowed_methods"` (default `["GET", "POST", "PUT", "PATCH", "DELETE"]`), `"allowed_headers"` (default `["content-type", "authorization"]`), `"max_age"` (default `600`) and `"expose_headers"` (default `[]`). Return a dict of response headers:
  - Raise `ValueError` if `allowed_origins` contains `"*"` while `allow_credentials` is true, even when the request has no origin.
  - No origin (not a CORS request): `{}`.
  - Origin not allowed (exact string match, so `https://app.example.com.evil.com` and `null` are not allowed): `{"Vary": "Origin"}`.
  - Allowed origin: `Access-Control-Allow-Origin` set to that origin and `Vary: Origin`. With `"*"` in the list use `Access-Control-Allow-Origin: *` and no `Vary`. Add `Access-Control-Allow-Credentials: true` when credentials are allowed and `Access-Control-Expose-Headers` (comma and space joined) when configured.
  - Preflight (`method == "OPTIONS"`): also `Access-Control-Allow-Methods`, `Access-Control-Allow-Headers` (both joined with `", "`) and `Access-Control-Max-Age` as a string.
- `security_headers(hsts=False)` returns `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cross-Origin-Resource-Policy: same-origin`, `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`, `X-Frame-Options: DENY`, and `Strict-Transport-Security: max-age=31536000; includeSubDomains` only when `hsts` is true.
- `is_same_origin_request(method, headers, allowed_origins)` for cookie-authenticated routes. `GET`, `HEAD` and `OPTIONS` (any case) are always `True`. For other methods: if `sec-fetch-site` is present, `True` only for `same-origin` or `none`. Otherwise, if `origin` is present, `True` only if it is in `allowed_origins`. If neither header is present, `False`. Header names in `headers` are lower-case.

## Run

```bash
npm run py -- check 07.06
```

Background: [Node.js version](../../../node/07-security/06-cors-csrf-headers/README.md), [identity and authorization](../../../../guides/identity-and-authorization.md).
