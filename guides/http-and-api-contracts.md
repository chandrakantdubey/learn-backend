# HTTP and API Contracts

An API contract is the observable agreement between a client and a service. It covers more than route names: method meaning, accepted representations, authentication, authorization, validation, status, response shape, caching, concurrency, pagination and retry behavior all affect clients.

## Learning outcomes

After this guide, you should be able to:

- trace a request through method, target, headers, representation and response;
- choose status codes and stable error shapes for a documented set of outcomes;
- explain safe and idempotent behavior without assuming a method guarantees business-level exactly-once execution;
- make concurrent updates detectable and describe a compatible API change.

## Request boundary

Treat every client-controlled value as untrusted: path and query parameters, headers, body fields, uploaded files and forwarded metadata. At the boundary:

1. Parse the representation and reject malformed syntax with a documented client error.
2. Validate shape, type, range, length, allowed enum values and cross-field rules.
3. Normalize only when normalization is part of the contract; do not silently coerce ambiguous input.
4. Authenticate the request and authorize the requested action against the target resource.
5. Invoke domain behavior and persistence only after those checks.

Validation answers “is this input well-formed and allowed by the contract?” Domain rules answer “is this operation valid in the current state?” For example, a quantity may be a positive integer but an order may still be unfulfillable. Keep these outcomes distinguishable to clients without exposing internal details.

*Figure: a request passes the boundary checks before any business logic runs, and each check has its own status code.*

```mermaid
flowchart LR
    R["request"] --> SZ{"size and content type ok?"}
    SZ -- "no" --> E1["413 / 415"]
    SZ -- "yes" --> AU{"authenticated?"}
    AU -- "no" --> E2["401"]
    AU -- "yes" --> VA{"valid input?"}
    VA -- "no" --> E3["400 / 422"]
    VA -- "yes" --> AZ{"allowed?"}
    AZ -- "no" --> E4["403 / 404"]
    AZ -- "yes" --> BL["business logic"]
```

## Method semantics and retries

HTTP defines method semantics, but method choice does not replace application-level reasoning about side effects.

| Method | Typical intent | Safe? | Idempotent by HTTP semantics? |
|---|---|---:|---:|
| `GET`, `HEAD`, `OPTIONS` | Read, inspect or discover capabilities | Yes | Yes |
| `PUT` | Create/replace the state at a known target URI | No | Yes |
| `DELETE` | Remove the target resource | No | Yes |
| `POST` | Submit a command or create a subordinate resource | No | No, by default |
| `PATCH` | Apply a set of changes to a target resource | No | Not inherently; the particular patch can be designed to be idempotent |

Idempotence means repeated identical requests have the same intended effect as one request. It does not mean responses are identical or that the server records no audit events. A client may retry an idempotent request after an ambiguous connection failure; a `POST` that charges a card or creates an order needs an explicit deduplication contract before automatic retry. Use an idempotency key scoped to the caller and operation, bind it to a request fingerprint, and define key expiry and replayed-response behavior.

Use conditional requests when a write depends on a version the client previously read. Return an `ETag`, accept `If-Match`, and reject a stale precondition (commonly `412 Precondition Failed`) rather than silently overwriting newer state. A patch format and its business operation determine whether repeating that patch is safe; do not infer that from the word “partial.”

*Figure: safe methods can be retried freely, idempotent methods can be repeated with the same effect, and POST needs an idempotency key to be retried safely.*

```mermaid
flowchart TD
    M["method"] --> SAFE["GET, HEAD, OPTIONS<br>safe: no state change"]
    M --> IDEM["PUT, DELETE<br>idempotent: same effect twice"]
    M --> POST["POST, PATCH<br>not idempotent"]
    SAFE --> R1["retry freely"]
    IDEM --> R2["retry freely"]
    POST --> R3["retry only with an<br>Idempotency-Key"]
```

## Status and error contract

Choose status codes by the protocol outcome, then define a stable machine-readable body for application-specific detail. Common cases include:

- `200` for a successful response with a representation; `201` for creation (include a `Location` when there is a new target); `204` for success with no response content.
- `400` for malformed request syntax or invalid framing; `401` when valid authentication credentials are required; `403` when the authenticated caller is not permitted; `404` when the target is absent or intentionally concealed.
- `409` for a conflict with current resource state; `412` for a failed request precondition; `422` when the representation is understood but its instructions cannot be processed under the contract.
- `429` for a caller-specific rate limit, with retry guidance when known; `5xx` for failures the server could not fulfill.

Keep error fields stable and safe to expose. RFC 9457 Problem Details is a standard option (`application/problem+json`) with `type`, `title`, `status`, optional `detail` and `instance`, plus documented extension fields. The detail should help the client correct the request; stack traces, SQL, secrets, tokens and internal hostnames belong in protected diagnostics, not public responses. Do not make clients parse human prose to identify an error.

## Contract design checklist

- Define field names, requiredness, nullability, defaults, bounds and unknown-field behavior.
- Define response fields and avoid returning internal database or identity-provider models directly.
- Document authentication scheme, authorization scope, rate limits, pagination and ordering.
- Specify empty, missing and invalid values separately where they have different meaning.
- Define concurrency and retry behavior for each write operation.
- Keep compatibility: add optional fields carefully; avoid changing meanings, removing fields or tightening accepted input without a migration plan.
- Describe deprecation and removal with a transition window when clients cannot upgrade atomically.
- Publish the contract in OpenAPI when it helps tooling and review; keep examples and error responses aligned with actual behavior.

## Practice lab: reservations API

Design `POST /reservations`, `GET /reservations/{id}` and an update operation. Write an OpenAPI fragment or equivalent contract before implementation. Define which caller may read a reservation, how duplicate submissions behave, what happens when capacity changed since the client read it, and the exact response for invalid dates, unavailable capacity, unauthorized access and stale updates. Implement the smallest endpoint set that can demonstrate these decisions.

## Completion check

You can show the contract and tests or repeatable requests for successful creation, malformed input, domain conflict, denied access, duplicate submission and stale-write detection. You can explain which retries are safe and why, and can evolve a response without unexpectedly breaking an existing client.

## Primary references

- [RFC 9110: HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110.html)
- [RFC 5789: PATCH Method for HTTP](https://www.rfc-editor.org/rfc/rfc5789.html)
- [RFC 9457: Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457.html)
- [OpenAPI Specification](https://spec.openapis.org/oas/latest.html)
