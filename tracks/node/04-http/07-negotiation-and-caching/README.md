# Content negotiation, ETags and Cache-Control

HTTP lets a client say what it can accept and what it already has. Honoring that saves bandwidth (304 Not Modified), prevents lost updates (412 Precondition Failed) and lets CDNs cache correctly.

<!-- diagram:04-http/07-negotiation-and-caching -->
*Figure: with an ETag, the second request sends the tag back. If the resource has not changed, the server answers 304 with no body and the client reuses its copy.*

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server
    C->>S: GET /report
    S-->>C: 200, ETag "a1b2", body (40 KB)
    Note over C: later
    C->>S: GET /report, If-None-Match "a1b2"
    alt unchanged
        S-->>C: 304 Not Modified, no body
    else changed
        S-->>C: 200, ETag "c3d4", new body
    end
```
<!-- /diagram:04-http/07-negotiation-and-caching -->

## Concepts

**Accept** lists media types with quality values: `application/json;q=0.9, text/html, */*;q=0.1`. The default `q` is 1. `q=0` means "not acceptable". Specificity matters: `text/html` beats `text/*` beats `*/*` when matching the same type. If nothing available is acceptable, answer `406`.

**ETag** is an opaque validator for one version of a representation, written in quotes: `"abc"`. A leading `W/` makes it weak (semantically equivalent, not byte-identical).

- `If-None-Match` on `GET`: if any listed tag matches the current one (weak comparison), answer `304` with no body. `*` matches any existing resource.
- `If-Match` on `PUT/PATCH/DELETE`: the write proceeds only if a listed tag matches the current one using strong comparison (weak tags never match). Otherwise answer `412`. `*` matches any existing resource. This is optimistic concurrency without a database lock.

**Cache-Control** directives: `no-store` (never keep), `no-cache` (keep, revalidate every time), `private` vs `public`, `max-age=N`, `immutable`, `stale-while-revalidate=N`.

## Your task

- `parseAccept(header)` returns `[{ type, q }]` sorted by `q` descending, then by specificity (exact, then `type/*`, then `*/*`), then original order. An empty or missing header means `[{ type: '*/*', q: 1 }]`. Ignore invalid `q` values by treating them as 1; clamp to `[0, 1]`.
- `negotiate(header, available)` returns the best member of `available` (preference order of `available` breaks ties) or `null`. Types with effective `q === 0` are excluded. The effective `q` for an available type uses its most specific matching range.
- `etagFor(body, { weak = false })` returns a quoted tag derived from SHA-256 of the body (first 16 bytes, base64url), prefixed `W/` when weak.
- `isNotModified(ifNoneMatch, currentEtag)` as described above (weak comparison, handles lists and `*`).
- `isPreconditionMet(ifMatch, currentEtag)` as described above (strong comparison). A missing `If-Match` header (undefined) means the precondition is met.
- `cacheControl({ maxAge, scope, noStore, noCache, immutable, staleWhileRevalidate })` builds the header. `noStore` returns exactly `no-store`. Otherwise directives appear in this order: scope (`public` or `private`), `no-cache`, `max-age=N`, `stale-while-revalidate=N`, `immutable`, joined by `, `.

## Run

```bash
npm run check -- 04.07
```

## Going deeper

[Raw HTTP server guide](../../../../guides/node-http-server-guide.md), [HTTP and API contracts](../../../../guides/http-and-api-contracts.md).
