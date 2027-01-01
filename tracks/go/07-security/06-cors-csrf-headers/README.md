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

```go
type CORSConfig struct {
	AllowedOrigins   []string // required; may contain "*"
	AllowCredentials bool
	AllowedMethods   []string // default GET, POST, PUT, PATCH, DELETE
	AllowedHeaders   []string // default content-type, authorization
	MaxAge           int      // seconds, default 600
	ExposeHeaders    []string
}
```

- `BuildCORSHeaders(origin, method string, cfg CORSConfig) (map[string]string, error)` returns the response headers (an empty non-nil map when there are none):
  - `"*"` together with `AllowCredentials` returns an error, even when there is no origin.
  - Empty `origin` (not a CORS request): no headers.
  - Origin not allowed (exact string match, so `https://app.example.com.evil.com` and `null` are rejected): only `Vary: Origin`.
  - Allowed origin: `Access-Control-Allow-Origin` set to it and `Vary: Origin`. With `"*"`, `Access-Control-Allow-Origin: *` and no `Vary`. Add `Access-Control-Allow-Credentials: true` when enabled and `Access-Control-Expose-Headers` (joined with `", "`) when configured.
  - Preflight (`method == "OPTIONS"`): also `Access-Control-Allow-Methods`, `Access-Control-Allow-Headers` (joined with `", "`) and `Access-Control-Max-Age`.
- `SecurityHeaders(hsts bool) map[string]string` returns `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cross-Origin-Resource-Policy: same-origin`, `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`, `X-Frame-Options: DENY`, and `Strict-Transport-Security: max-age=31536000; includeSubDomains` only when `hsts` is true.
- `IsSameOriginRequest(r *http.Request, allowedOrigins []string) bool`. `GET`, `HEAD` and `OPTIONS` are always true. For other methods: if `Sec-Fetch-Site` is present, true only for `same-origin` or `none`. Otherwise, if `Origin` is present, true only if it is allowed. If neither is present, false.

## Run

```bash
npm run go -- check 07.06
```

Background: [Node.js version](../../../node/07-security/06-cors-csrf-headers/README.md), [identity and authorization](../../../../guides/identity-and-authorization.md).
