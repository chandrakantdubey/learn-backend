# Reservation API: inventory that cannot be oversold

Build an HTTP service that reserves limited inventory. The engineering problem is keeping stock correct while requests race, retry, fail halfway and come from users who must not see each other's data. It combines the lessons: routing and bodies (04), validation, pagination and idempotency (05), transactions and migrations (06), authorization (07) and health checks (10).

The project is test-driven. A provided acceptance suite describes the contract; you make it pass.

## Run

```bash
npm run project -- reservation-api               # run the acceptance suite against YOUR code in node/starter/
npm run project -- reservation-api --reference   # run it against the reference solution (what CI verifies)
```

Implement `createApp` in [`node/starter/app.mjs`](node/starter/app.mjs). Use only Node built-ins (`node:http`, `node:sqlite`, `node:crypto`). Reuse your own code from the lessons. Read [`node/reference/app.mjs`](node/reference/app.mjs) only after you have tried; it is one possible design (about 250 lines).

## Interface

```js
const app = createApp({ db, tokens });   // db: a DatabaseSync; tokens: { 'tok_ann': 'ann', ... }
app.server                               // http.Server (not listening); the tests call listen(0)
app.addItem({ sku, name, quantity })     // administrative seeding used by the tests
```

`createApp` owns the schema: it must create its tables on the (empty) `db` it is given, ideally through versioned migrations.

## Contract

All bodies are JSON. Errors have the shape `{ "error": { "code": "...", "message": "..." } }`.

| Request | Success | Failures |
|---|---|---|
| `GET /healthz` | `200 {"status":"ok"}`, no auth | |
| `GET /v1/items?limit=&after=` | `200 {"data":[{sku,name,available}],"nextCursor":string\|null}` ordered by `sku`; `limit` 1-100, default 20; `after` is an opaque cursor | `400 invalid_query` |
| `POST /v1/reservations` body `{sku, quantity}`, header `Idempotency-Key` | `201 {id, sku, quantity, status:"active"}`, `Location: /v1/reservations/{id}` | `400 validation_failed` (quantity must be an integer 1-10; sku non-empty string), `400 idempotency_key_required`, `404 item_not_found`, `409 insufficient_stock`, `413`, `415`, `422 idempotency_key_reuse` |
| `GET /v1/reservations?limit=&after=` | `200 {"data":[...],"nextCursor":...}` caller's reservations ordered by id | `400 invalid_query` |
| `GET /v1/reservations/:id` | `200` the reservation | `404 not_found` (also when it belongs to someone else) |
| `POST /v1/reservations/:id/cancel` | `200` the reservation with `status:"cancelled"`; stock is restored exactly once | `404 not_found` |

- Every `/v1` route requires `Authorization: Bearer <token>`; otherwise `401 unauthenticated`. An unknown token is also `401`.
- Unknown routes: `404 not_found`. Wrong method on a known path: `405 method_not_allowed` with `Allow`.
- **Idempotency**: the key is scoped to the caller. Repeating the same key with the same request returns the original `201` response again with the header `Idempotent-Replay: true`, creates nothing and takes no stock. The same key with a different body is `422 idempotency_key_reuse`. Only successful creations are remembered; a failed attempt (for example `409`) can be retried with the same key.
- Cancelling an already-cancelled reservation returns `200` with the cancelled reservation and does not release stock a second time.
- Request bodies are limited to 16 KiB.

*Figure: a reservation takes stock atomically with its creation, and cancelling returns the stock exactly once. A repeated request with the same idempotency key replays the original response and takes no stock.*

```mermaid
stateDiagram-v2
    [*] --> Active: POST /v1/reservations (stock -= quantity)
    Active --> Cancelled: POST /cancel (stock += quantity, once)
    Cancelled --> Cancelled: cancel again (200, no stock change)
    Cancelled --> [*]
```

## Invariant

For every item, at all times:

> `available + SUM(quantity of active reservations) = total`, and `0 <= available <= total`.

Enforce what you can with database constraints, and make the check-and-decrement a single atomic step (lesson 06.06).

## Stretch goals

Each is a meaningful extension; none is covered by the provided tests.

- Time-based reservation expiry that returns stock.
- PostgreSQL instead of SQLite (`SELECT ... FOR UPDATE` or a conditional `UPDATE ... RETURNING`; test real concurrency with several connections).
- Structured request logs with a request id and a `/metrics` endpoint (lessons 10.01 and 10.02).
- Rate limiting per token (lesson 05.05) and graceful shutdown (lesson 09.04).
- An OpenAPI document for the contract above.
