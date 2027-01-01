# Outbox and inbox: reliable messaging without distributed transactions

Two problems appear whenever a service changes its database **and** tells another system about it.

**Dual write.** `INSERT order` then `publish("order.created")`. If the process dies between them the order exists but nobody hears about it. Reverse the order and a message can announce an order that was rolled back. A database transaction cannot span your database and a message broker.

**Duplicate delivery.** Brokers and webhooks deliver *at least once*. A consumer that handles the same message twice charges twice.

<!-- diagram:09-reliability/05-outbox-and-inbox -->
*Figure: the data change and the event are written in one transaction. A separate relay publishes outbox rows at least once, and the consumer's inbox drops duplicates by message id.*

```mermaid
flowchart LR
    subgraph Service["Order service"]
        T["one transaction:<br>UPDATE orders<br>INSERT outbox row"] --> OB[("outbox")]
        RL["relay"] --> OB
    end
    RL -- "publish, then mark sent<br>(at least once)" --> BR[["message broker"]]
    BR --> IN{"Consumer inbox:<br>message id seen?"}
    IN -- "yes" --> SKIP["skip duplicate"]
    IN -- "no" --> H["handle, then record id"]
```
<!-- /diagram:09-reliability/05-outbox-and-inbox -->

## Transactional outbox

Write the business change and a row in an `outbox` table **in the same local transaction**. A separate dispatcher reads unsent rows, publishes them, and marks them sent. If publishing fails or the process crashes before marking, the row is sent again: at-least-once, never lost.

## Idempotent inbox

The consumer records each message id in a `processed_messages` table **in the same transaction** as its effect. A repeat id hits the primary key and is skipped. If the handler fails, the transaction rolls back, including the id, so a retry can succeed. At-least-once delivery plus an idempotent consumer gives exactly-once *effect*.

## Your task

`setup(db)` (provided) creates:

```sql
outbox(id INTEGER PRIMARY KEY, topic TEXT NOT NULL, payload TEXT NOT NULL, sent_at TEXT)
processed_messages(id TEXT PRIMARY KEY, processed_at TEXT NOT NULL)
```

Implement, using `withTransaction`-style `BEGIN IMMEDIATE`/`COMMIT`/`ROLLBACK` (or savepoints when already inside a transaction; check `db.isTransaction`):

- `enqueue(db, topic, payload)` inserts an outbox row (payload as JSON text) and returns its id. It must work inside a caller's transaction and must **not** open or commit its own transaction when `db.isTransaction` is true.
- `dispatch(db, send, { batchSize = 100 } = {})` reads unsent rows in id order (up to `batchSize`), calls `await send({ id, topic, payload })` for each one (payload parsed), and sets `sent_at` after each successful send. On the first failure stop and rethrow, leaving that row and later rows unsent; earlier rows stay marked. Returns the number sent.
- `processOnce(db, message, handler)` where `message = { id, payload }`: in one transaction insert the id into `processed_messages`; if it already exists return `'duplicate'` without calling `handler`; otherwise call `handler(db, payload)` (synchronous, it may write to `db`) and commit, returning `'processed'`. If `handler` throws, roll back everything (including the id) and rethrow.

## Run

```bash
npm run check -- 09.05
```

## Going deeper

[Async work and messaging](../../../../guides/async-work-and-messaging.md), [Testing, observability and operations](../../../../guides/testing-observability-operations.md).
