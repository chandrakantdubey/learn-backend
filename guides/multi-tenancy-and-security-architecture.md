# Multi-tenancy and security architecture

Practice: lessons [07](../curriculum/07-security.md), projects [auth-service](../projects/auth-service/README.md), [billing](../projects/billing/README.md). Related: [Identity and authorization](identity-and-authorization.md). Further reading: [Security and identity resources](../docs/learning-resources/security-and-identity.md).

## Tenant isolation models

| Model | Isolation | Cost | Notes |
|---|---|---|---|
| Shared tables with a `tenant_id` column | logical | lowest | every query must filter; enforce with row-level security or a mandatory repository layer |
| Schema per tenant | medium | medium | migrations run per schema; connection and catalog overhead at scale |
| Database per tenant | strong | highest | easy per-tenant backup, restore and data residency |

Start with shared tables unless contracts or regulation demand more. Keep tenant id in every key, cache key, queue message and log line.

Controls that make shared models safe:

- Tenant id comes from the authenticated token, never from the request body.
- Row-level security or a query wrapper that cannot omit the tenant filter.
- Tests that create two tenants and assert that tenant A cannot read or change tenant B's data on every endpoint.
- Per-tenant quotas and rate limits so a noisy tenant cannot starve others.

## Authorization model

- Authentication proves who. Authorization decides what. Check on every request, at the resource level ([lesson 07](../curriculum/07-security.md)), not only at the route.
- Start with roles scoped to a tenant. Move to attribute- or relationship-based rules when roles multiply.
- Deny by default. Log authorization failures.
- Prefer short-lived access tokens with refresh tokens that can be revoked. Keep an audit log of sensitive actions.

## Threat modeling

Ask for each component and data flow: what could an attacker do (spoofing, tampering, repudiation, information disclosure, denial of service, elevation of privilege)? Write down the top risks and the control for each. Revisit when the design changes.

Typical controls:

- Validate input at the boundary and encode output.
- Parameterized queries only.
- TLS everywhere, including internal traffic.
- Least-privilege credentials for each service and each database role.
- Signed webhooks with timestamps to block replays ([lesson 07.07](../tracks/node/07-security/07-signed-webhooks)).
- Dependency scanning and a pinned, minimal base image.
- CORS, CSRF and security headers where browsers are involved ([lesson 07.06](../tracks/node/07-security/06-cors-csrf-headers)).

## Secrets, keys and data

- Encrypt data at rest and use a managed key service. Keep keys out of the application database.
- Hash passwords with a slow, salted algorithm (scrypt, argon2, bcrypt).
- Minimize and expire personal data. Plan for export and deletion requests from the start.
- Per-tenant encryption keys make tenant deletion and key revocation simple, at a cost in complexity.

## Billing boundaries

Meter usage with idempotent events, keep the ledger append-only, reconcile with the payment provider, and make webhook handling idempotent. See the [billing project](../projects/billing/README.md).
