# CORS, CSRF and security headers

Browsers enforce the **same-origin policy**: a page on `https://a.example` cannot read responses from `https://api.b.example` unless the API opts in with CORS headers. CORS controls who may *read* cross-origin responses. It does not authenticate anyone, and it does not stop a cross-site form POST from being *sent*. That is what CSRF defenses are for.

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

- `buildCorsHeaders({ origin, method, requestHeaders }, config)` with `config = { allowedOrigins: [], allowCredentials: false, allowedMethods: ['GET','POST','PUT','PATCH','DELETE'], allowedHeaders: ['content-type','authorization'], maxAgeSec: 600, exposeHeaders: [] }` (all optional except `allowedOrigins`) returns a headers object:
  - No `Origin` header (not a CORS request): `{}`.
  - Origin not in `allowedOrigins`: `{ Vary: 'Origin' }` only.
  - Allowed origin: `Access-Control-Allow-Origin` = that origin, `Vary: 'Origin'`, `Access-Control-Allow-Credentials: 'true'` when enabled, `Access-Control-Expose-Headers` when configured.
  - Preflight (`method === 'OPTIONS'`): also `Access-Control-Allow-Methods`, `Access-Control-Allow-Headers`, `Access-Control-Max-Age`. The allowed headers are the config list, comma-joined.
  - `allowedOrigins` may contain `'*'` only when `allowCredentials` is false; otherwise throw `Error` at call time. With `'*'`, the response uses `Access-Control-Allow-Origin: *` (still with `Vary: Origin` omitted).
- `securityHeaders({ hsts = false })` returns the header object listed above (HSTS value `max-age=31536000; includeSubDomains` only when `hsts`).
- `isSameOriginRequest({ method, headers }, { allowedOrigins })` for cookie-authenticated routes. `GET/HEAD/OPTIONS` are always `true`. For other methods: if `sec-fetch-site` is present, `true` only for `same-origin` or `none`; otherwise if `origin` is present, `true` only if it is in `allowedOrigins`; if neither header is present, `false`. Header names in `headers` are lower-case.

## Run

```bash
npm run check -- 07.06
```

## Going deeper

[Identity and authorization](../../../../guides/identity-and-authorization.md).
