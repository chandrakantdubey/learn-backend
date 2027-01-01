# SaaS auth service

Build the identity system behind a multi-tenant SaaS product: sign-up with email verification, login with brute-force lockout, short-lived access tokens with rotating refresh tokens and reuse detection, password reset, two-factor authentication (TOTP), API keys, and organizations with role-based access control. One HTTP JSON service on `node:http` and `node:sqlite`. No libraries: you implement the password hashing, JWT signing and TOTP yourself, and the tests attack them.

This is the project to read the [identity and authorization guide](../../guides/identity-and-authorization.md) for first, and to revisit lessons [07.01 to 07.04](../../tracks/node/07-security).

## Contract

`createApp({ db, mailer, now = Date.now, secret, passwordCost = 16384, baseUrl = 'https://app.example.com', appName = 'Acme' })` returns `{ server }` (an `http.Server` that is not listening). `db` is an empty `DatabaseSync`: create your schema on it (use migrations). `mailer.send({ to, subject, text })` delivers email (may be async). `now()` returns milliseconds; every expiry and lockout uses it so tests can move time. `passwordCost` is scrypt's `N`.

All bodies are JSON; errors are `{ "error": { "code": "...", "message": "..." } }`. A request body over 100 KiB is `413`, invalid JSON `400 invalid_json`, an unknown route `404 not_found`.

### Tokens and lifetimes

| Item | Format | Lifetime |
|---|---|---|
| Access token | JWT HS256 signed with `secret`, claims `sub` (user id), `sid` (session id), `typ: "access"`, `iat`, `exp` (seconds) | 15 minutes |
| Refresh token | opaque `rt_` + 32 random bytes (base64url) | 30 days, single use |
| Email verification token | 32 random bytes (base64url) | 24 hours |
| Password reset token | 32 random bytes (base64url) | 1 hour |
| API key | `sk_live_<8 hex chars>_<32 random bytes base64url>` | until revoked |

Emails carry the raw token in a link: `<baseUrl>/verify-email?token=<token>` and `<baseUrl>/reset-password?token=<token>`. **Store only a SHA-256 hash of every token, refresh token and API key.** The database must never contain a raw token, key or password; the tests scan every table.

An access token is only valid while its session (`sid`) is not revoked: check the session on every request so logout and reuse detection take effect immediately.

*Figure: sign-up, verification and login. Only hashes of tokens are stored, and an access token is checked against its session on every request so logout takes effect at once.*

```mermaid
sequenceDiagram
    participant U as User
    participant A as Auth service
    participant M as Mailer
    U->>A: POST /signup email, password
    A->>A: hash password, store SHA-256 of the verify token
    A->>M: link with the raw verify token
    U->>A: POST /verify-email token
    A->>A: hash, match, mark verified
    U->>A: POST /login
    A-->>U: access JWT (15 min, sid) + refresh token (30 days)
    U->>A: GET /me with the access token
    A->>A: verify JWT, check session sid not revoked
```

### Endpoints

| Request | Success | Failures |
|---|---|---|
| `POST /signup` `{ email, password, orgName? }` | `201 { userId, orgId }`; creates the user (email lower-cased and trimmed), an organization (default name `"<local part>'s workspace"`) with the user as `owner`, and sends the verification email | `400 validation_failed` (bad email; password shorter than 10 or longer than 128 characters), `409 email_taken` |
| `POST /verify-email` `{ token }` | `200 { verified: true }`, token becomes unusable | `400 invalid_token` (unknown, used or expired) |
| `POST /verify-email/resend` `{ email }` | `202` always; for an existing unverified user, invalidate older verification tokens and mail a new one | |
| `POST /login` `{ email, password, totp? }` | `200 { accessToken, refreshToken, tokenType: "Bearer", expiresIn: 900 }` | `401 invalid_credentials` (same response for unknown email and wrong password, and take comparable time), `403 email_not_verified` (only after the correct password), `401 totp_required`, `401 invalid_totp`, `429 account_locked` with `Retry-After` |
| `POST /token/refresh` `{ refreshToken }` | `200` a new token pair; the old refresh token is spent | `401 invalid_refresh_token` (unknown, expired, session revoked), `401 refresh_reuse_detected` (a spent token was presented: revoke the whole session) |
| `POST /logout` (Bearer access token) | `204`, the session is revoked | `401` |
| `POST /password/forgot` `{ email }` | `202` always; a reset email only if the user exists | |
| `POST /password/reset` `{ token, password }` | `200`; sets the password, clears lockout, marks the email verified, revokes **all** the user's sessions, spends the token | `400 validation_failed` (weak password; the token is **not** spent), `400 invalid_token` |
| `GET /me` (Bearer access token or API key) | `200 { id, email, emailVerified, totpEnabled, orgs: [{ id, name, role }] }` | `401 unauthenticated` |
| `POST /2fa/setup` (access token) | `200 { secret, otpauthUrl }`; stores a pending secret (base32, 20 random bytes, no padding); `otpauthUrl` is `otpauth://totp/<appName>:<email>?secret=<secret>&issuer=<appName>` (URL-encode the label parts) | `409 already_enabled` |
| `POST /2fa/enable` `{ code }` | `200 { enabled: true }` | `400 invalid_totp` |
| `POST /2fa/disable` `{ password, code }` | `200 { enabled: false }` | `401 invalid_credentials`, `400 invalid_totp` |
| `POST /api-keys` `{ name }` (access token) | `201 { id, name, prefix, key }`, the full key is shown only now | `400 validation_failed` |
| `GET /api-keys` (access token) | `200 { data: [{ id, name, prefix, createdAt, lastUsedAt }] }` (never the key) | |
| `DELETE /api-keys/:id` (access token) | `204`; the key stops working | `404 not_found` (also for someone else's key) |
| `GET /orgs` / `POST /orgs` `{ name }` | list the caller's orgs / `201 { id, name, role: "owner" }` | |
| `GET /orgs/:id/members` | `200 { data: [{ userId, email, role }] }` for any member | `404` for a non-member |
| `POST /orgs/:id/members` `{ email, role = "member" }` | `201`; owner and admin add `member`s, only the owner adds `admin`s | `400` role `owner` or unknown; `403 forbidden`; `404 user_not_found`; `409 already_member` |
| `PATCH /orgs/:id/members/:userId` `{ role }` | `200`; owner only | `403`, `404`, `400 cannot_change_owner` |
| `DELETE /orgs/:id/members/:userId` | `204`; owner and admin remove members (an admin cannot remove an admin or the owner); anyone may remove themselves except the owner | `403`, `404`, `400 owner_cannot_leave` |

"Access token" endpoints (`/logout`, `/2fa/*`, `/api-keys*`) reject API keys with `401`. Every other authenticated endpoint accepts either. A missing, malformed, tampered, expired or revoked credential is `401 unauthenticated`. An API key acts with its owner's permissions.

*Figure: refresh tokens rotate on every use. Reusing an old refresh token is treated as theft and revokes the whole session.*

```mermaid
stateDiagram-v2
    [*] --> Active: login issues R1
    Active --> Active: refresh with current token, rotate
    Active --> Revoked: old token reused
    Active --> Revoked: logout
    Active --> Expired: 30 days unused
    Revoked --> [*]
    Expired --> [*]
```

### Lockout

After 5 consecutive failed password or TOTP checks for an account, lock it for 15 minutes: the response is `429 account_locked` with a `Retry-After` header (seconds) and **even the correct password is refused** until the lock expires. A successful login resets the counter. Requests for unknown emails never lock anything.

### TOTP (RFC 6238)

HMAC-SHA1 over an 8-byte big-endian counter `floor(unixSeconds / 30)`, dynamic truncation (RFC 4226), 6 digits. Accept the current step and one step either side. A step already used for a successful login cannot be used again (reject codes whose step is not greater than the last accepted step).

*Figure: lockout counts failed logins per account and locks it for a while after too many, without revealing to the caller whether the email exists.*

```mermaid
flowchart TD
    L["POST /login"] --> LK{"account locked?"}
    LK -- "yes" --> E429["423 or 429, locked until T"]
    LK -- "no" --> PW{"password correct?"}
    PW -- "no" --> CNT["failed + 1"]
    CNT --> MAX{"failed >= limit?"}
    MAX -- "yes" --> LOCK["lock for the lockout period"]
    MAX -- "no" --> E401["401 invalid credentials"]
    LOCK --> E401
    PW -- "yes" --> RESET["failed = 0, issue tokens"]
```

## Cryptographic helpers

The tests check these exports against RFC vectors:

- `base32Encode(buffer)` (RFC 4648 alphabet, **no padding**), `base32Decode(text)` (ignores padding, spaces, and case; throws `Error` for other characters).
- `hotp(secretBuffer, counter, digits = 6)` returns a zero-padded string.
- `totp(secretBuffer, timeMs, { step = 30, digits = 6 } = {})`.

## Tips

- Schema sketch: `users`, `tokens(hash, user_id, kind, expires_at, used_at)`, `sessions(id, user_id, revoked_at)`, `refresh_tokens(hash, session_id, expires_at, used_at)`, `orgs`, `memberships(org_id, user_id, role)`, `api_keys(id, user_id, prefix, hash, revoked_at, last_used_at)`.
- Do the slow work (password hashing) before opening a database transaction; spend a token and apply its effect in one transaction.
- Compare secrets with `timingSafeEqual` or by looking up a hash in an indexed column.
- To equalize login timing for unknown emails, verify the password against a precomputed dummy hash.
- Return `404`, not `403`, for organizations the caller does not belong to: do not confirm they exist.

## Stretch goals

Recovery codes for 2FA, encrypting TOTP secrets at rest, per-IP rate limiting (lesson 05.05), OAuth 2.0 authorization-code flow with PKCE as a provider, passkeys (WebAuthn), an audit log, session listing and per-device revocation, `Idempotency-Key` on sign-up.
