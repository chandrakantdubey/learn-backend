# Identity and Authorization

Authentication establishes which principal is presenting a credential. Authorization decides whether that principal may perform a particular action on a particular resource in its current context. A valid login alone never proves access to every object or field.

## Learning outcomes

- Draw the trust boundaries and identify the principal used by each request.
- Choose a suitable session or token approach without implementing cryptographic protocols yourself.
- Enforce permissions at function, object and property levels.
- Test both allowed and denied access, including access across users or tenants.

## Build an access model first

Before adding middleware, list:

1. **Principals:** end users, administrators, services and anonymous callers.
2. **Resources:** records and collections, including tenant-owned and sensitive fields.
3. **Actions:** read, create, update, delete, export, approve and administrative operations.
4. **Relationships:** ownership, membership, delegation and role assignment.
5. **Trust boundaries:** browser, API gateway, service, database, queue and external identity provider.

For every route, ask separately: may this principal call this function? May they act on this specific object? May they read or change these specific properties? These correspond to distinct authorization checks. A route guard that verifies only “user is logged in” is not sufficient.

## Authentication choices

- **Server-side session:** the browser stores an opaque session identifier; server-side state can be revoked centrally. Protect cookie sessions with `Secure`, `HttpOnly` and an appropriate `SameSite` policy. Use CSRF defenses when browsers automatically attach credentials to cross-site requests.
- **Bearer token:** the client explicitly sends a credential, often useful for APIs and service-to-service calls. Define audience, issuer, scope, expiry, key rotation and revocation behavior. A signed token is not encrypted; its claims may be visible to its holder.
- **Federated identity:** use a maintained identity provider and protocol library for OIDC/OAuth flows. Validate redirect URIs, state and nonce as applicable; do not accept an identity based only on an unverified email claim.

Select the smallest approach that fits clients and revocation needs. Avoid rolling your own password reset, token signing, OAuth or session cryptography. Store passwords only as salted, deliberately expensive password hashes using a maintained library and current guidance; never encrypt a password for later recovery or log credentials.

*Figure: a browser sign-in with the authorization code flow and PKCE: the code is useless without the verifier that only the client holds.*

```mermaid
sequenceDiagram
    participant U as Browser
    participant App as Your app
    participant IdP as Identity provider
    App->>App: make verifier, challenge = SHA256(verifier)
    U->>IdP: authorize?client_id, redirect_uri, state, code_challenge
    IdP->>U: login and consent
    IdP-->>U: redirect with code and state
    U->>App: code, state
    App->>IdP: token request: code + code_verifier
    IdP-->>App: ID token, access token, refresh token
    App->>App: verify ID token, create session
```

## OAuth and OIDC flow decisions

Use a maintained protocol library and identity provider rather than implementing OAuth or token verification yourself. For the authorization-code flow, public clients must use PKCE; confidential clients should use it as well. Require exact registered redirect-URI matching and bind each authorization response to its initiating transaction with PKCE or a unique `state` value. For OIDC, validate the issuer and nonce as required by the selected flow. Avoid the Implicit grant and the Resource Owner Password Credentials grant.

A browser app that directly acts as an OAuth client is a public client with browser-specific token risks. Compare that design with a backend-for-frontend or a server-owned application session using [RFC 10017](https://www.rfc-editor.org/rfc/rfc10017.html); the right choice depends on the client and threat model. None of these architectures removes the need for server-side resource authorization.

## Enforce authorization near the data

Derive the principal from a verified credential, then scope resource lookup or mutation to the principal's permissions. For a tenant-owned object, prefer a query constrained by both object identifier and authorized tenant/owner, and return a deliberate not-found or forbidden outcome according to the API's disclosure policy. Do not rely on client-supplied `userId`, `tenantId`, role or ownership fields as proof.

Use an allow-list of writable properties. Separate input and output schemas from persistence models so a client cannot set `role`, `ownerId`, `isAdmin`, billing state or other server-controlled fields through mass assignment. Apply authorization to background jobs and internal APIs as well as browser routes. “Internal network” is not an authorization policy.

Prefer least privilege: narrow database roles, scopes and service credentials; separate administrative actions; and avoid broad wildcard permissions. Fail closed when identity or policy evaluation is unavailable unless a specifically designed, safe degraded mode exists.

*Figure: authentication happens once at the edge, authorization happens near the data on every access, with the tenant taken from the verified identity.*

```mermaid
flowchart LR
    R["request"] --> AN["authenticate<br>session or token"]
    AN --> CTX["principal: user, tenant, roles"]
    CTX --> H["handler"]
    H --> REPO["repository<br>WHERE tenant_id = principal.tenant"]
    REPO --> POL{"policy: may this principal<br>act on this row?"}
    POL -- "no" --> DENY["403 or 404"]
    POL -- "yes" --> OK["proceed"]
```

## Security tests

Create an access matrix with rows for principal/resource/action and expected outcome. Include:

- unauthenticated request to a protected operation;
- a valid user accessing their own record;
- one user attempting to read, update, delete or export another user's record;
- a user attempting to change server-controlled properties;
- low-privilege principal invoking an administrator-only function;
- expired, malformed, wrong-audience or revoked credential where applicable;
- tenant boundary crossing and background execution identity.

Check response bodies and side effects too: a denied request must not mutate state or leak protected fields through error text, list counts, export jobs or logs.

*Figure: refresh-token rotation: every refresh returns a new token and invalidates the old one. Presenting an old token again means it was stolen, so the whole family is revoked.*

```mermaid
sequenceDiagram
    participant C as Client
    participant A as Auth server
    participant X as Attacker
    C->>A: refresh with R1
    A-->>C: access token, R2 (R1 now used)
    X->>A: refresh with stolen R1
    A->>A: R1 already used: reuse detected
    A-->>X: 401
    A->>A: revoke R2 and the whole family
    C->>A: refresh with R2
    A-->>C: 401, sign in again
```

## Practice lab: multi-tenant notes

Add users, organizations and private notes to the API. Define owner and organization membership rules. Implement read/list/update/delete with server-side scoping and a field allow-list. Write a table of expected access outcomes and tests for at least two organizations. If using browser cookies, document the CSRF design; if using tokens, document issuer, audience, lifetime and revocation expectations.

## Completion check

Show the access matrix, the server-side enforcement points and tests proving both permitted and denied actions. Demonstrate that changing an identifier or adding a privileged field to a request cannot cross the tenant boundary or change protected state. Explain credential storage, rotation/revocation and what is recorded safely for audit.

## Primary references

- [OWASP API Security Project](https://owasp.org/projects/api-security-project)
- [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)
- [OWASP Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)
- [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [OWASP Cross-Site Request Forgery Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
- [OpenID Connect Core](https://openid.net/specs/openid-connect-core-1_0.html)
- [RFC 9700: OAuth 2.0 Security Best Current Practice](https://www.rfc-editor.org/rfc/rfc9700.html)
- [RFC 10017: OAuth 2.0 for Browser-Based Applications](https://www.rfc-editor.org/rfc/rfc10017.html)
