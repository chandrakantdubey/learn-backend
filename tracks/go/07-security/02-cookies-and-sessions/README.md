# Cookies

Browsers send `Cookie: a=1; b=2` and receive `Set-Cookie: a=1; Max-Age=60; Path=/; Secure; HttpOnly; SameSite=Lax`. A session cookie is the key to an account, so its attributes matter: `HttpOnly` hides it from scripts (limits XSS damage), `Secure` keeps it off plain HTTP, and `SameSite` limits cross-site sends (CSRF defense). Go's `net/http` has cookie helpers; here you build the logic yourself so you know exactly what is sent.

<!-- diagram:07-security/02-cookies-and-sessions -->
*Figure: the server sets a session cookie with restrictive attributes. The browser sends it back only over HTTPS, hides it from scripts, and leaves it off most cross-site requests.*

```mermaid
sequenceDiagram
    participant B as Browser
    participant S as Server
    B->>S: POST /login (credentials)
    S-->>B: Set-Cookie: sid=..., HttpOnly, Secure, SameSite=Lax, Path=/, Max-Age=3600
    Note over B: HttpOnly: not readable by JavaScript<br>Secure: only sent over HTTPS
    B->>S: GET /account, Cookie: sid=...
    S-->>B: 200 (session found)
    Note over B: SameSite=Lax: not sent on cross-site<br>POST, fetch or iframe requests
```
<!-- /diagram:07-security/02-cookies-and-sessions -->

## Your task

- `ParseCookieHeader(header string) map[string]string`: split on `;`, trim each pair, split at the **first** `=`. Skip pairs without `=` or with an empty name. If a name repeats, the first value wins. Strip one pair of surrounding double quotes from a value, then percent-decode it with `url.PathUnescape` (a `+` stays a `+`; if decoding fails keep the raw value).
- `SerializeSetCookie(name, value string, o CookieOptions) (string, error)` where

```go
type CookieOptions struct {
	MaxAge   *int // nil means unset; 0 is allowed
	Path     string
	Domain   string
	Secure   bool
	HTTPOnly bool
	SameSite string // "", "Strict", "Lax" or "None"
}
```

  - Output `name=<encoded value>` first, then the attributes in this order: `Max-Age=<n>`, `Path=<path>`, `Domain=<domain>`, `Secure`, `HttpOnly`, `SameSite=<value>`, separated by `"; "`. Leave out attributes that are not set (empty string, nil, false).
  - Percent-encode the value byte by byte: leave `A-Z a-z 0-9 - . _ ~` as they are and write every other byte as `%XX` (upper-case hex).
  - Return `ErrInvalidCookie` if `name` is empty or contains anything other than letters, digits and ``!#$%&'*+-.^_`|~``, if `SameSite` is not one of the allowed spellings (exact case), if `SameSite == "None"` without `Secure`, or if `Path` or `Domain` contains `;` or a control character.

## Run

```bash
npm run go -- check 07.02
```

Background: [JavaScript version](../../../node/07-security/02-cookies-and-sessions/README.md), [identity and authorization](../../../../guides/identity-and-authorization.md).
