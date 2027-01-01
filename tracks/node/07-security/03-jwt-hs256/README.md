# JSON Web Tokens (HS256)

A JWT is `base64url(header).base64url(payload).base64url(signature)`. The signature is an HMAC over the first two parts, so anyone holding the secret can verify the token without a database lookup. The payload is **encoded, not encrypted**: anyone can read it. Put no secrets in it.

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

## The mistakes that matter

1. **Trusting the header's `alg`.** The attacker controls the header. `{"alg":"none"}` historically meant "no signature". Verify with the algorithm *you* chose and reject anything else.
2. **Not checking `exp`.** A token without expiry is valid forever. Always require it.
3. **Comparing signatures with `===`.** Use `timingSafeEqual`.
4. **Not checking `iss` / `aud`.** A token minted for service A should not be accepted by service B.
5. **Putting tokens in `localStorage`.** Readable by any XSS. Prefer an `HttpOnly` cookie.
6. **Revocation.** A stateless token is valid until `exp`; use short lifetimes plus refresh tokens you can revoke.

Claims used here (RFC 7519): `iss` issuer, `sub` subject, `aud` audience, `exp` expiry, `nbf` not before, `iat` issued at. Times are NumericDate: seconds since the epoch.

## Your task

- `signJwt(payload, secret, { expiresInSec, now = Date.now })` returns an HS256 token. It adds `iat = floor(now/1000)` and `exp = iat + expiresInSec` (required; positive integer or `RangeError`). The header is exactly `{"alg":"HS256","typ":"JWT"}`. Do not mutate `payload`.
- `verifyJwt(token, secret, { now = Date.now, issuer, audience, clockToleranceSec = 0 })` returns the payload or throws `JwtError` (provided) with a `code`:
  - `malformed`: not exactly three base64url segments, or header/payload is not a JSON object.
  - `unsupported_alg`: header `alg` is not exactly `HS256`.
  - `bad_signature`: signature mismatch (compare in constant time, check lengths first).
  - `bad_claim`: missing/non-numeric `exp`; `issuer` given and `iss` differs; `audience` given and `aud` (string or array) does not include it.
  - `expired`: `now >= (exp + tolerance) * 1000`.
  - `not_yet_valid`: `nbf` present and `now < (nbf - tolerance) * 1000`.
  Check order: structure, algorithm, signature, then claims. Never read claims from an unverified token.

## Run

```bash
npm run check -- 07.03
```

## Going deeper

[Identity and authorization](../../../../guides/identity-and-authorization.md).
