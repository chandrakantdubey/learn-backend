# Capstone: Inventory Reservation API

Build one authenticated backend service that reserves limited inventory. The central engineering problem is preserving the stock invariant when requests race, retry, fail, or arrive from users who do not own a reservation. This specification is a learning prompt; implement runnable code in a separate practice project.

## Choose one stack

Use one of the paths from the [16-week learning plan](../curriculum/16-week-learning-plan.md): TypeScript with Node.js/Express or Python with FastAPI. Use PostgreSQL as the source of truth. Read the focused labs for [HTTP contracts](../guides/http-and-api-contracts.md), [transactions](../guides/data-and-transactions.md), [authorization](../guides/identity-and-authorization.md), and [testing and operations](../guides/testing-observability-operations.md).

## Product brief

A signed-in user can see available products, reserve a positive quantity, list their reservations, read one of their reservations, and cancel an active reservation. Cancellation releases the quantity exactly once. An active reservation remains in effect until cancelled; time-based expiration is an optional extension.

### In scope

- A versioned JSON API with runtime validation and a stable error contract.
- An authenticated principal supplied by a maintained identity integration or a clearly isolated local development identity adapter.
- Resource-level authorization for every reservation read and mutation.
- PostgreSQL schema, migrations, constraints, and a transaction that prevents overselling.
- Idempotent create and cancel behavior for client retries.
- Bounded pagination, request sizes, timeouts, and concurrency.
- Focused unit, API, and real-PostgreSQL concurrency tests.
- Logs, health/readiness behavior, and a local run/recovery guide.

### Explicit non-goals

Do not add payments, a shopping cart, a distributed inventory feed, multi-region writes, a cache, or a broker to the core version. Add an extension only when it answers a stated requirement and has a failure/recovery plan.

## Domain and invariants

Model at least `inventory_items` and `reservations`. Choose and document identifiers, timestamps, indexes, migration strategy, and whether the reservation owner is a user or tenant. Useful database constraints include a unique SKU, `total_quantity >= 0`, `0 <= available_quantity <= total_quantity`, `quantity > 0`, a valid reservation status, and foreign keys to the item and owner.

With no stock-adjustment endpoint in the core project, preserve this invariant for each item:

> `available_quantity + SUM(quantity of active reservations) = total_quantity`

A database check on `available_quantity` is necessary but not sufficient to prove this cross-row invariant. If you later support stock adjustments, define how the capacity change and existing active reservations interact before adding the endpoint. The inventory change and reservation insert must be atomic. Choose a concurrency strategy such as a conditional `UPDATE ... WHERE available_quantity >= requested_quantity RETURNING ...` or a row lock followed by a check and update. Keep the transaction short and handle deadlocks or serialization failures with bounded, safe retries. Do not read stock, release the transaction, and later write based on the stale value.

Cancellation must transition an active reservation once and restore its quantity in the same transaction. Make the cancel operation safe to retry: repeated or concurrent cancellation must return the documented terminal outcome without releasing stock twice. If using idempotency records, persist the cancel result in the same transaction; otherwise define how a retry reads and returns the already-cancelled state. Model the state transition in the database condition, not only in application memory.

For idempotency, scope a key to the authenticated principal and operation. Persist enough information to identify the normalized request and replay the original semantic result. A repeated key with a different request must have documented conflict behavior. Store the reservation and its idempotency result atomically so a process crash after commit but before the HTTP response cannot create a duplicate reservation on retry.

## API contract to define

Start with these operations and refine their exact schemas and status codes in an OpenAPI document or equivalent:

| Operation | Purpose | Contract decisions |
|---|---|---|
| `GET /v1/items` | Browse available items | Bounded page size, stable ordering, cursor semantics, whether zero-stock items appear |
| `POST /v1/reservations` | Reserve an item quantity | Quantity limits, idempotency key, out-of-stock response, response after a retry |
| `GET /v1/reservations` | List the caller's reservations | Owner scope, filters, cursor and sort order |
| `GET /v1/reservations/{id}` | Read one reservation | Consistent not-found/forbidden policy for another user's ID |
| `POST /v1/reservations/{id}/cancel` | Cancel an active reservation | Repeated cancellation behavior and conflict for invalid state |

Validate at the API boundary, then enforce invariants again in PostgreSQL. Do not accept an owner ID from the request as proof of identity. Use a consistent error envelope; include stable machine-readable codes and a request/correlation ID without returning SQL details or secrets.

## Milestones

1. **Weeks 1–4 — model and protocol:** write user stories, non-goals, error cases, a threat sketch, and the initial API contract. Trace one request from HTTP parsing through the runtime.
2. **Weeks 5–7 — schema and boundaries:** design the tables and migrations; implement validation, error mapping, and owner-scoped reads. Record why each constraint and index exists.
3. **Weeks 8–10 — correctness:** implement create/cancel transactions, idempotency, and authorization. Write tests for normal behavior and run concurrency cases against PostgreSQL.
4. **Weeks 11–13 — operations and failures:** add useful telemetry and readiness semantics. Inject database failures, duplicate requests/retries, and process interruption; document which extensions you deliberately omit.
5. **Weeks 14–16 — release and review:** make a clean local setup reproducible, inspect query plans with representative data, measure a bounded workload, and present the evidence and remaining risks.

## Acceptance scenarios

- **Normal reservation:** with 8 units available, reserving 3 creates one active reservation and leaves 5 available.
- **Invalid input:** zero, negative, non-integer, missing, and over-limit quantities are rejected before changing stock.
- **Concurrent oversell attempt:** with 5 units available, issue many concurrent requests for one unit. Exactly 5 may succeed; available stock never becomes negative and failed requests create no active reservations.
- **Duplicate create:** retry the same principal, key, and request concurrently and after an intentionally dropped response. The client sees one semantic result, one reservation exists, and stock was decremented once. Reusing the key with a different request follows the documented conflict rule.
- **Owner isolation:** a second user cannot list, read, or cancel the first user's reservation. Verify the database row and stock remain unchanged after denied requests.
- **Concurrent cancellation:** cancel one reservation concurrently more than once. The reservation reaches its terminal state once and stock is restored once.
- **Atomic rollback:** force an error between the inventory update and reservation insert. The transaction rolls back both changes; no partial success is returned.
- **Dependency failure:** make PostgreSQL unavailable or time out a request. The service does not claim success without a committed reservation; clients can safely retry using the same idempotency key if the outcome was ambiguous.
- **Migration and restore:** migrate from a prior schema and restore a backup into a clean local environment. Verify item/reservation relationships and complete one reserve/cancel flow.

For each scenario, retain setup, expected result, observed result, the exact command or procedure, and the application/database versions. Test locking and transaction behavior against PostgreSQL; a different database engine may have different concurrency semantics.

## Completion evidence

The capstone is complete when another learner can reproduce the core flow and inspect:

- the API contract, schema diagram or table notes, migration history, and threat sketch;
- automated evidence for authorization, input failures, concurrent stock limits, idempotency, rollback, and cancellation;
- a short explanation of the concurrency strategy, transaction boundary, retry policy, and query plan;
- a clean setup guide, configuration/secrets note, health/readiness behavior, and recovery steps;
- one measured workload with dataset size, environment, latency and the chosen capacity limit;
- known limitations and at least one explicit decision to keep the core system simpler.

## Primary references

- [PostgreSQL explicit locking](https://www.postgresql.org/docs/current/explicit-locking.html) — row locks and their transaction lifetime.
- [PostgreSQL `UPDATE`](https://www.postgresql.org/docs/current/sql-update.html) — conditional updates and returned rows.
- [RFC 9110: HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110.html) and [RFC 9457: Problem Details](https://www.rfc-editor.org/rfc/rfc9457.html) — method semantics and standardized HTTP error details.
- [OpenAPI Specification](https://spec.openapis.org/oas/latest.html) — machine-readable contract.
- [OWASP API Security Project](https://owasp.org/projects/api-security-project) — access-control and API threat review.
