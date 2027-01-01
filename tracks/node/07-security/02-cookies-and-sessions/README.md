# Cookies and server-side sessions

HTTP is stateless. After login the server hands the browser an unguessable session id in a cookie; the browser returns it on every request and the server looks up who it belongs to.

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

## Cookie attributes that matter

| Attribute | Effect |
|---|---|
| `HttpOnly` | JavaScript cannot read it, so XSS cannot steal the session id |
| `Secure` | sent only over HTTPS |
| `SameSite=Lax` / `Strict` | not sent on cross-site requests (CSRF mitigation). `None` allows cross-site and **requires** `Secure` |
| `Max-Age` / `Expires` | lifetime; without them it is a session cookie |
| `Path` / `Domain` | scope. Omitting `Domain` keeps the cookie host-only, which is safer |

## Concepts

- Session ids come from a CSPRNG (`crypto.randomBytes`), at least 128 bits. Never derive them from user data or `Math.random()`.
- Store a hash of the id (SHA-256) server-side, so a leaked session table does not hand out live sessions.
- Idle expiry: each use extends the session (sliding window). Absolute lifetime is a second limit; here we implement the sliding one.
- **Session fixation**: if the id stays the same across login, an attacker who planted an id before login owns the session after. Issue a new id at login (`regenerate`).
- A logout must delete the server-side record. Clearing the cookie alone leaves a stolen id valid.
- Cookie values are limited to a restricted character set; percent-encode them.

## Your task

- `parseCookies(header)` parses `Cookie: a=1; b=hello%20world`. Names and values are trimmed; values are percent-decoded (if decoding fails keep the raw text); the first occurrence of a name wins; pairs without `=` are skipped; the keys `__proto__`, `constructor` and `prototype` are skipped. A missing header gives `{}`.
- `serializeCookie(name, value, options)` builds a `Set-Cookie` value. Options: `maxAge` (seconds), `path`, `domain`, `httpOnly`, `secure`, `sameSite` (`'Strict' | 'Lax' | 'None'`, case-insensitive input). Output order: `name=value`, `Max-Age`, `Path`, `Domain`, `HttpOnly`, `Secure`, `SameSite`, separated by `; `. Throw `TypeError` for an invalid cookie name (must match `^[A-Za-z0-9!#$%&'*+.^_`|~-]+$`), for a non-integer `maxAge`, for `sameSite: 'None'` without `secure`, and for `path`/`domain` containing `;` or control characters. Encode the value with `encodeURIComponent`.
- `createSessionStore({ idleMs, now = Date.now })`:
  - `create(data)` returns a new id (32 random bytes, base64url).
  - `get(id)` returns a copy of the data and extends the expiry to `now + idleMs`; returns `undefined` for unknown or expired ids (and removes expired ones).
  - `regenerate(id)` moves the data to a new id and invalidates the old one; returns the new id, or `undefined` if the old id is invalid.
  - `destroy(id)` removes the session.
  - `size` is the number of live entries (expired ones are purged first).

## Run

```bash
npm run check -- 07.02
```

## Going deeper

[Identity and authorization](../../../../guides/identity-and-authorization.md).
