# Signed tokens

A signed token lets a server trust a claim without storing a session: the payload is readable by anyone, but only the holder of the secret can produce a valid signature. This is the idea behind JWTs. It is **signing**, not encryption: never put secrets in the payload.

<!-- diagram:07-security/03-jwt-hs256 -->
*Figure: the server signs header and payload with a secret. On each request it recomputes the signature and compares in constant time before it reads any claim, then checks expiry.*

```mermaid
flowchart TD
    A["header.payload.signature"] --> B{"Three parts,<br>valid base64url and JSON,<br>alg is HS256?"}
    B -- "no" --> M["malformed"]
    B -- "yes" --> C["HMAC-SHA256(secret, header.payload)"]
    C --> D{"constant-time equal<br>to signature?"}
    D -- "no" --> BS["bad_signature"]
    D -- "yes" --> E{"now < exp?"}
    E -- "no" --> EX["expired"]
    E -- "yes" --> OK["trust the claims"]
```
<!-- /diagram:07-security/03-jwt-hs256 -->

## Format

```text
base64url(header) . base64url(payload) . base64url(signature)
```

- header: `{"alg":"HS256","typ":"JWT"}` as JSON.
- payload: the claims plus `exp`, a Unix time in seconds.
- signature: HMAC-SHA256 of `headerB64 + "." + payloadB64` with the secret.
- base64url means the URL-safe alphabet without `=` padding (`base64.RawURLEncoding`).

## Your task

- `Sign(payload map[string]any, secret string, now, ttl int64) (string, error)` returns the token. It adds `exp = now + ttl` to a copy of `payload`.
- `Verify(token, secret string, now int64) (map[string]any, error)` returns the payload.
- On failure return a `*TokenError` whose `Reason` is `"malformed"` (not three parts, bad base64 or JSON, or the header algorithm is not `HS256`), `"bad_signature"`, or `"expired"` (`now >= exp`). Check the signature **before** the expiry and compare in constant time (`hmac.Equal`).
- Reject a header whose `alg` is not `HS256`. Accepting `alg: none` was a famous JWT vulnerability.
- Numbers decoded from JSON are `float64`.

## Run

```bash
npm run go -- check 07.03
```

Background: [Identity and authorization](../../../../guides/identity-and-authorization.md).
