# Security

Security is mostly a set of specific, testable rules applied every time. This module covers identity (password hashing, sessions and cookies, signed tokens), authorization at the level of each resource, guarding against untrusted input (path traversal, SSRF), browser-facing defenses (CORS, CSRF, security headers) and verifying webhooks.

## Ideas that hold in every language

- Hash passwords with a slow, salted algorithm. Compare secrets in constant time.
- A signed token proves integrity, not secrecy. Verify the signature before reading the claims, and reject `alg: none`.
- Authorize every request against the specific resource, not just the route. Return `404` for another tenant's data so its existence does not leak.
- Treat paths, URLs and headers from clients as hostile. Normalize, then check against an allowlist.
- Cookies carrying sessions need `HttpOnly`, `Secure` and `SameSite`. Cookie-authenticated writes need a CSRF check.
- Webhooks are signed with a timestamp to block replays.

*Figure: every request passes identity checks first and then an authorization decision for the specific resource. Input that leaves the service (paths, URLs) is checked before use.*

```mermaid
flowchart LR
    REQ["request"] --> ORIG{"cross-site write?<br>CSRF check"}
    ORIG -- "rejected" --> E403a["403"]
    ORIG -- "ok" --> ID{"who is it?<br>session cookie or signed token"}
    ID -- "unknown" --> E401["401"]
    ID -- "user" --> AZ{"may this user do this<br>to this resource?"}
    AZ -- "other tenant" --> E404["404"]
    AZ -- "no" --> E403b["403"]
    AZ -- "yes" --> IN["validate paths and URLs<br>before touching files or the network"]
    IN --> OK["handler"]
```

## Where languages differ

Every standard library has HMAC and SHA-256. Python has `hashlib.pbkdf2_hmac` and `scrypt` built in, Node.js has `crypto.scrypt`, and Go keeps scrypt and argon2 in `golang.org/x/crypto`, so the Go and Python lessons build PBKDF2 from HMAC to show the mechanism.

## Lessons

<!-- generated:lessons -->
| Topic | Node.js | Python | Go |
|---|---|---|---|
| Password hashing | [07.01](../../tracks/node/07-security/01-password-hashing/README.md) | [07.01](../../tracks/python/07-security/01-password-hashing/README.md) | [07.01](../../tracks/go/07-security/01-password-hashing/README.md) |
| Cookies and server-side sessions | [07.02](../../tracks/node/07-security/02-cookies-and-sessions/README.md) | [07.02](../../tracks/python/07-security/02-cookies-and-sessions/README.md) | [07.02](../../tracks/go/07-security/02-cookies-and-sessions/README.md) |
| Signed tokens (JWT, HS256) | [07.03](../../tracks/node/07-security/03-jwt-hs256/README.md) | [07.03](../../tracks/python/07-security/03-jwt-hs256/README.md) | [07.03](../../tracks/go/07-security/03-jwt-hs256/README.md) |
| Authorization | [07.04](../../tracks/node/07-security/04-authorization/README.md) | [07.04](../../tracks/python/07-security/04-authorization/README.md) | [07.04](../../tracks/go/07-security/04-authorization/README.md) |
| Defending against untrusted input | [07.05](../../tracks/node/07-security/05-untrusted-input/README.md) | [07.05](../../tracks/python/07-security/05-untrusted-input/README.md) | [07.05](../../tracks/go/07-security/05-untrusted-input/README.md) |
| CORS, CSRF and security headers | [07.06](../../tracks/node/07-security/06-cors-csrf-headers/README.md) | [07.06](../../tracks/python/07-security/06-cors-csrf-headers/README.md) | [07.06](../../tracks/go/07-security/06-cors-csrf-headers/README.md) |
| Signed webhooks | [07.07](../../tracks/node/07-security/07-signed-webhooks/README.md) | [07.07](../../tracks/python/07-security/07-signed-webhooks/README.md) | [07.07](../../tracks/go/07-security/07-signed-webhooks/README.md) |
| Output encoding and CSP | [07.08](../../tracks/node/07-security/08-output-encoding/README.md) | [07.08](../../tracks/python/07-security/08-output-encoding/README.md) | [07.08](../../tracks/go/07-security/08-output-encoding/README.md) |
| CSRF protection middleware | [07.09](../../tracks/node/07-security/09-csrf/README.md) | [07.09](../../tracks/python/07-security/09-csrf/README.md) | [07.09](../../tracks/go/07-security/09-csrf/README.md) |
| Safe file uploads | [07.10](../../tracks/node/07-security/10-safe-uploads/README.md) | [07.10](../../tracks/python/07-security/10-safe-uploads/README.md) | [07.10](../../tracks/go/07-security/10-safe-uploads/README.md) |
<!-- /generated:lessons -->

## Go deeper

[Identity and authorization](../../guides/identity-and-authorization.md), [multi-tenancy and security architecture](../../guides/multi-tenancy-and-security-architecture.md), [security and identity resources](../../docs/learning-resources/security-and-identity.md).
