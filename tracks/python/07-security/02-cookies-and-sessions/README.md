# Cookies

Browsers send `Cookie: a=1; b=2` and receive `Set-Cookie: a=1; Max-Age=60; Path=/; Secure; HttpOnly; SameSite=Lax`. A session cookie is the key to an account, so its attributes matter: `HttpOnly` hides it from scripts (limits XSS damage), `Secure` keeps it off plain HTTP, and `SameSite` limits cross-site sends (CSRF defense).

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

- `parse_cookie_header(header)` returns a dict. Split on `;`, trim each pair, split at the **first** `=`. Skip pairs without `=` or with an empty name. If a name repeats, the first value wins. Strip one pair of surrounding double quotes from a value, then percent-decode it (`urllib.parse.unquote`; a `+` stays a `+`).
- `serialize_set_cookie(name, value, *, max_age=None, path=None, domain=None, secure=False, http_only=False, same_site=None)` returns the header value:
  - `name=<encoded value>` first, then the attributes in this order: `Max-Age=<int>`, `Path=<path>`, `Domain=<domain>`, `Secure`, `HttpOnly`, `SameSite=<value>`. Separate with `"; "`. Leave out attributes that are not set.
  - Percent-encode the value with `urllib.parse.quote(value, safe="")`.
  - Raise `ValueError` if `name` is empty or contains anything other than letters, digits and ``!#$%&'*+-.^_`|~`` (RFC 6265 token characters), if `same_site` is not `"Strict"`, `"Lax"` or `"None"` (exact case), if `same_site == "None"` without `secure`, if `max_age` is not an int, or if `path` or `domain` contains `;` or a control character.

## Run

```bash
npm run py -- check 07.02
```

Background: [JavaScript version](../../../node/07-security/02-cookies-and-sessions/README.md), [identity and authorization](../../../../guides/identity-and-authorization.md).
