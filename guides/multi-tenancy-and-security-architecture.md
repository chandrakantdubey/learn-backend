# Multi-tenancy and security architecture

Practice: lessons [07](../curriculum/security/README.md), projects [auth-service](../projects/auth-service/README.md), [billing](../projects/billing/README.md). Related: [Identity and authorization](identity-and-authorization.md). Further reading: [Security and identity resources](../docs/learning-resources/security-and-identity.md).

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

*Figure: three ways to isolate tenants, from cheapest to strongest. Shared tables need the tenant filter on every query, which row-level security can enforce.*

```mermaid
flowchart LR
    subgraph Shared["shared tables"]
        T1[("orders<br>tenant_id = a, b, c")]
    end
    subgraph Schema["schema per tenant"]
        S1[("a.orders")]
        S2[("b.orders")]
    end
    subgraph Database["database per tenant"]
        D1[("db_a")]
        D2[("db_b")]
    end
    Shared -- "more isolation, more cost" --> Schema --> Database
```

## Authorization model

- Authentication proves who. Authorization decides what. Check on every request, at the resource level ([lesson 07](../curriculum/security/README.md)), not only at the route.
- Start with roles scoped to a tenant. Move to attribute- or relationship-based rules when roles multiply.
- Deny by default. Log authorization failures.
- Prefer short-lived access tokens with refresh tokens that can be revoked. Keep an audit log of sensitive actions.

*Figure: the tenant id comes only from the verified token and is applied inside every query, so no request parameter can switch tenants.*

```mermaid
flowchart LR
    TOK["verified token<br>tenant = acme"] --> CTX["request context"]
    BODY["request body<br>tenant = globex"] -. "ignored" .-> X["never used for scoping"]
    CTX --> REPO["repository adds<br>WHERE tenant_id = acme"]
    REPO --> RLS[("row-level security<br>as a second guard")]
```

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

*Figure: threat modeling walks each data flow and asks the STRIDE questions, then records the top risks and their controls.*

```mermaid
flowchart TD
    DF["each data flow:<br>browser to API, API to DB, webhook in"] --> S["Spoofing: who is calling?"]
    DF --> T["Tampering: can data change on the way?"]
    DF --> R["Repudiation: can we prove who did it?"]
    DF --> I["Information disclosure: what can leak?"]
    DF --> D["Denial of service: what can be exhausted?"]
    DF --> E["Elevation of privilege: how could a user act as admin?"]
```

## Secrets, keys and data

- Encrypt data at rest and use a managed key service. Keep keys out of the application database.
- Hash passwords with a slow, salted algorithm (scrypt, argon2, bcrypt).
- Minimize and expire personal data. Plan for export and deletion requests from the start.
- Per-tenant encryption keys make tenant deletion and key revocation simple, at a cost in complexity.

## Billing boundaries

Meter usage with idempotent events, keep the ledger append-only, reconcile with the payment provider, and make webhook handling idempotent. See the [billing project](../projects/billing/README.md).
