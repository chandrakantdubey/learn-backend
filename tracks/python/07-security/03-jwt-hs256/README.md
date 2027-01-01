# Signed tokens

A signed token lets a server trust a claim without storing a session: the payload is readable by anyone, but only the holder of the secret can produce a valid signature. This is the idea behind JWTs. It is **signing**, not encryption: never put secrets in the payload.

## Format

```text
base64url(header) . base64url(payload) . base64url(signature)
```

- header: `{"alg":"HS256","typ":"JWT"}` as JSON.
- payload: the claims, plus `exp`, a Unix time in seconds.
- signature: HMAC-SHA256 of `header_b64 + "." + payload_b64` using the secret.
- base64url means the URL-safe alphabet with the `=` padding removed.

## Your task

- `sign(payload, secret, now, ttl)` returns the token. It adds `exp = now + ttl` to a copy of `payload`.
- `verify(token, secret, now)` returns the payload dict.
- On failure raise `TokenError` whose `.reason` is `"malformed"` (not three parts, bad base64 or JSON, or wrong header algorithm), `"bad_signature"`, or `"expired"` (`now >= exp`). Check the signature **before** the expiry, and compare signatures in constant time (`hmac.compare_digest`).
- Reject a header whose `alg` is not `HS256`. (Accepting `alg: none` was a famous JWT vulnerability.)

## Run

```bash
npm run py -- check 07.03
```

Background: [Identity and authorization](../../../../guides/identity-and-authorization.md).
