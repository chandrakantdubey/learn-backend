# API design

An API is a promise to clients you do not control. This module covers the parts that make that promise safe to keep: validating input and reporting every error at once, paginating with cursors, filtering and sorting against an allowlist, making writes idempotent, rate limiting, and partial updates with optimistic locking.

## Ideas that hold in every language

- Validate at the boundary, return all field errors together with stable machine-readable codes, and never trust the client's types.
- Offset pagination breaks under concurrent writes and gets slow. Cursor (keyset) pagination is stable and fast.
- Sort and filter fields come from an allowlist, never interpolated into a query.
- Retries are normal, so writes need idempotency keys. The same key with a different body is a conflict.
- A token bucket allows bursts and enforces an average rate. Return `429` with `Retry-After`.
- `PATCH` with JSON Merge Patch changes only what is sent. Pair it with a version check so two editors cannot overwrite each other.

*Figure: a write request passes through the API contract in a fixed order: rate limit, validation, idempotency, then the version check before the change is applied.*

```mermaid
flowchart LR
    Q["PATCH /items/7<br>Idempotency-Key, If-Match"] --> RL{"token available?"}
    RL -- "no" --> E429["429 + Retry-After"]
    RL -- "yes" --> V{"body valid?"}
    V -- "no" --> E422["422 with every field error"]
    V -- "yes" --> I{"key seen before?"}
    I -- "same body" --> REPLAY["replay stored response"]
    I -- "other body" --> E409["409 conflict"]
    I -- "new" --> VER{"version matches?"}
    VER -- "no" --> E412["412 version conflict"]
    VER -- "yes" --> OK["apply merge patch<br>200, version + 1"]
```

## Where languages differ

The contracts are the same. What changes is how types are checked: Python needs explicit `isinstance` checks (and `True` is an `int`), Go's static types catch some errors at compile time but JSON decoding still needs validation, and JavaScript has no integers distinct from floats.

## Lessons

<!-- generated:lessons -->
| Topic | Node.js | Python | Go |
|---|---|---|---|
| Input validation | [05.01](../../tracks/node/05-api-design/01-input-validation/README.md) | [05.01](../../tracks/python/05-api-design/01-input-validation/README.md) | [05.01](../../tracks/go/05-api-design/01-input-validation/README.md) |
| Pagination | [05.02](../../tracks/node/05-api-design/02-pagination/README.md) | [05.02](../../tracks/python/05-api-design/02-pagination/README.md) | [05.02](../../tracks/go/05-api-design/02-pagination/README.md) |
| Filtering and sorting safely | [05.03](../../tracks/node/05-api-design/03-filtering-and-sorting/README.md) | [05.03](../../tracks/python/05-api-design/03-filtering-and-sorting/README.md) | [05.03](../../tracks/go/05-api-design/03-filtering-and-sorting/README.md) |
| Idempotency keys | [05.04](../../tracks/node/05-api-design/04-idempotency/README.md) | [05.04](../../tracks/python/05-api-design/04-idempotency/README.md) | [05.04](../../tracks/go/05-api-design/04-idempotency/README.md) |
| Rate limiting with a token bucket | [05.05](../../tracks/node/05-api-design/05-rate-limiting/README.md) | [05.05](../../tracks/python/05-api-design/05-rate-limiting/README.md) | [05.05](../../tracks/go/05-api-design/05-rate-limiting/README.md) |
| Partial updates and optimistic concurrency | [05.06](../../tracks/node/05-api-design/06-merge-patch-and-versions/README.md) | [05.06](../../tracks/python/05-api-design/06-merge-patch-and-versions/README.md) | [05.06](../../tracks/go/05-api-design/06-merge-patch-and-versions/README.md) |
<!-- /generated:lessons -->

## Go deeper

[HTTP and API contracts](../../guides/http-and-api-contracts.md), [APIs and HTTP design resources](../../docs/learning-resources/apis-and-http-design.md), [rate limiter design](../../docs/architecture/rate-limiter-service.md).
