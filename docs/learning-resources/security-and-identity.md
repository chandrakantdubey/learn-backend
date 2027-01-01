# Security and identity

Backend code is the last line of defense: it must treat every input as hostile, authenticate and authorize every request, and store secrets so that a leak is survivable. Most real incidents are ordinary mistakes (missing authorization checks, injection, leaked credentials), not exotic cryptography.

## What to learn, in order

1. Threat modeling: assets, trust boundaries, attackers, STRIDE, abuse cases.
2. Input handling: injection (SQL, command, template), path traversal, SSRF, deserialization, request smuggling, file upload risks.
3. Authentication: password storage (memory-hard hashes), sessions and cookies, tokens and JWT pitfalls, multi-factor authentication, account recovery, enumeration and lockout.
4. Authorization: RBAC and ABAC, object-level checks (IDOR/BOLA), tenant isolation, default deny.
5. Federated identity: OAuth 2.0, OpenID Connect, PKCE, token storage, refresh rotation.
6. Browser-facing controls: same-origin policy, CORS, CSRF, CSP, security headers, `SameSite`.
7. Cryptography in practice: hashing versus MACs versus encryption, constant-time comparison, key management, envelope encryption, TLS configuration.
8. Secrets and supply chain: environment and vaults, rotation, dependency risk, lockfiles, provenance.
9. Detection and response: audit logs, anomaly signals, rate limiting, incident handling.

## Standards and checklists

- [OWASP Top 10](https://owasp.org/www-project-top-ten/), [OWASP API Security Top 10](https://owasp.org/API-Security/), [OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/), [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/).
- [NIST SP 800-63B: digital identity, authentication](https://pages.nist.gov/800-63-3/sp800-63b.html): current password and authenticator guidance.
- [OWASP Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) and [Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) cheat sheets.
- [RFC 6749: OAuth 2.0](https://www.rfc-editor.org/rfc/rfc6749.html), [RFC 7636: PKCE](https://www.rfc-editor.org/rfc/rfc7636.html), [RFC 9700: OAuth security best current practice](https://www.rfc-editor.org/rfc/rfc9700.html), [OpenID Connect Core](https://openid.net/specs/openid-connect-core-1_0.html).
- [RFC 7519: JWT](https://www.rfc-editor.org/rfc/rfc7519.html), [RFC 8725: JWT best current practices](https://www.rfc-editor.org/rfc/rfc8725.html), [RFC 6238: TOTP](https://www.rfc-editor.org/rfc/rfc6238.html).
- [Mozilla web security guidelines](https://infosec.mozilla.org/guidelines/web_security) and [Mozilla Observatory](https://developer.mozilla.org/en-US/observatory).
- [Threat Modeling Manifesto](https://www.threatmodelingmanifesto.org/), [SLSA](https://slsa.dev/) (supply-chain integrity levels).

## Practice platforms

- [PortSwigger Web Security Academy](https://portswigger.net/web-security): free labs for every common web vulnerability class.
- [Cryptopals](https://cryptopals.com/): attack real cryptographic mistakes to learn why the rules exist.
- [OAuth 2.0 Simplified](https://www.oauth.com/) and [oauth.net/2](https://oauth.net/2/): readable guides to the flows.
- [Have I Been Pwned: Pwned Passwords API](https://haveibeenpwned.com/API/v3#PwnedPasswords): breach checks using k-anonymity.

## Articles and books

- [Cryptographic Right Answers](https://www.latacora.com/blog/2018/04/03/cryptographic-right-answers/) (Latacora): which primitive to pick, stated plainly.
- [Building Secure and Reliable Systems](https://sre.google/books/building-secure-reliable-systems/) (Google, free online): security as a design property.
- [Dan Boneh's cryptography course](https://crypto.stanford.edu/~dabo/courses/OnlineCrypto/): rigorous introduction to modern cryptography.
- [Troy Hunt's blog](https://www.troyhunt.com/) and [Scott Helme's blog](https://scotthelme.co.uk/): practical web security and breach analysis.
- [Node.js security best practices](https://nodejs.org/en/learn/getting-started/security-best-practices).

## Videos

- [Computerphile: public key cryptography](https://www.youtube.com/watch?v=GSIDS_lvRv4).
- [TLS 1.2 and 1.3 explained by example](https://www.youtube.com/watch?v=AlE5X1NlHgg).
- [LiveOverflow](https://www.youtube.com/@LiveOverflow): approachable security research and CTF walkthroughs.

## Practice in this repository

- Lessons: [module 07 (security)](../../curriculum/security/README.md), [06.05 SQL injection and repositories](../../tracks/node/06-databases/05-repository-and-injection).
- Guide: [identity and authorization](../../guides/identity-and-authorization.md).
- Projects: [auth-service](../../projects/auth-service/README.md), [smtp-mail](../../projects/smtp-mail/README.md) (header injection), [reservation-api](../../projects/reservation-api/README.md) (object-level authorization).
