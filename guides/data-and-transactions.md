# Data and Transactions

Persistence is part of the service's correctness boundary. A database schema should make invalid states difficult to store, and application code should make the unit of work and its failure behavior clear.

## Learning outcomes

- Translate domain rules into keys, constraints and relationships.
- Choose a transaction boundary and explain what it guarantees under concurrent requests.
- Evolve a populated schema without assuming every application instance changes at once.
- Distinguish a database transaction from an end-to-end distributed workflow.

## Start with invariants

Write domain rules as statements that must remain true, such as “one active reservation exists per seat and show” or “a line item's quantity is positive.” Then choose the strongest practical enforcement point:

| Rule | Useful enforcement |
|---|---|
| A value is required or within a range | `NOT NULL`, `CHECK`, plus boundary validation for a clear client error |
| A reference must exist | Foreign key |
| A natural key is unique | `UNIQUE` constraint or unique index |
| A multi-row change is all-or-nothing | Transaction |
| A decision depends on a version | Conditional update, optimistic version or appropriate lock |
| A query needs a specific access path | Index justified by measured query and write cost |

Application validation improves usability but can race: two requests can both observe “available” before either writes. A database constraint or atomic conditional write is the final guard for invariants that must survive concurrency. Handle the resulting constraint conflict as a defined domain outcome.

## Transaction boundaries and concurrency

A transaction should encompass the database changes that jointly establish one invariant. Keep it short: avoid network calls, user interaction or slow computation while holding locks. If a transaction fails, it should leave no partial database state. This guarantee does not roll back an email, payment provider call or message sent to another system.

Common concurrency tools:

- **Unique constraint:** let the database arbitrate competing claims for one unique value.
- **Atomic conditional update:** update only while a condition holds, and inspect the affected-row count.
- **Optimistic concurrency:** include a version or original value in the update predicate; report a conflict if no row matched.
- **Row locking:** serialize a critical section when the workflow genuinely requires it; understand lock duration and deadlock behavior.
- **Isolation level:** choose based on the anomaly the operation must prevent. Stronger isolation may abort transactions; applications must safely retry the complete transaction where appropriate.

Do not assume a sequence of separate reads and writes is atomic. Do not hold a lock while calling an external service. A timeout can leave the caller unsure whether a commit happened; design commands so the caller can query the outcome or safely deduplicate a retry.

*Figure: a lost update: two requests read the same stock and both write back their own result. A conditional update or a row lock makes the second one see the first.*

```mermaid
sequenceDiagram
    participant A as Request A
    participant DB as Database
    participant B as Request B
    A->>DB: SELECT stock (5)
    B->>DB: SELECT stock (5)
    A->>DB: UPDATE stock = 4
    B->>DB: UPDATE stock = 4
    Note over DB: two sold, stock shows 4: one sale lost
    Note over A,B: fix: UPDATE stock = stock - 1 WHERE stock > 0<br>and check the affected row count
```

## Migrations and data evolution

Treat schema changes as deployed software. A safer expand/backfill/contract sequence is:

1. **Expand:** add a backward-compatible column/table/index or accept both old and new shapes.
2. **Deploy compatibility:** application versions can operate while old and new schema forms coexist.
3. **Backfill:** migrate existing rows in bounded, observable batches; make the process restartable.
4. **Switch reads and writes:** verify the new path and compare counts or invariants.
5. **Contract:** remove the old shape only after old application versions and rollback needs have passed.

Consider table locks, index build behavior, default values on large tables, replication lag, data volume and rollback. A down migration is not always safe after new data has been written; document forward recovery when reversing would lose information.

*Figure: expand and contract changes a schema without downtime: add the new shape, write both, backfill, switch reads, and only then remove the old shape.*

```mermaid
flowchart LR
    E["expand:<br>add new column"] --> DW["deploy:<br>write old + new"]
    DW --> BF["backfill in batches"]
    BF --> RN["deploy:<br>read new"]
    RN --> C["contract:<br>stop writing old, drop it later"]
```

## ORM and query discipline

An ORM can map objects, compose queries and manage unit-of-work state. It does not remove the need to understand generated SQL, query count, transaction scope, locking, null behavior or migration output. Watch for N+1 queries and accidental unbounded result sets. Use explicit projections and pagination for user-facing collections; inspect a query plan before adding an index. Indexes consume disk and make writes more expensive.

## External effects and the outbox pattern

If a database change must result in a message, writing the row and publishing directly creates a dual-write gap: either can succeed while the other fails. The transactional outbox stores the domain change and an event record in the same database transaction. A publisher later sends unpublished records and marks them delivered. Since delivery can repeat, consumers must be idempotent. The outbox gives durable intent and recoverability; it does not create a global transaction or guarantee exactly-once delivery.

*Figure: never call an external service inside a database transaction. Record the intent in the transaction and let a worker perform the side effect afterwards.*

```mermaid
flowchart LR
    BAD["BEGIN, update order,<br>call payment API (2 s),<br>COMMIT"] -. "locks held for seconds,<br>charge without a commit on crash" .-> X["avoid"]
    GOOD["BEGIN, update order,<br>insert outbox row, COMMIT"] --> W["worker calls the payment API<br>with an idempotency key"]
```

## Practice lab: limited inventory

Model products, inventory and reservations in PostgreSQL. Add a database-level rule that prevents overselling. Implement a reservation that remains correct when two requests compete for the final unit. Add a migration that introduces a new required field to existing rows using a staged backfill. Simulate a failure after the database commit but before a downstream notification, then document a recovery design.

## Completion check

Show the schema constraints, transaction boundary and one concurrency test or reproducible two-request exercise. Explain what happens after a deadlock, timeout or constraint violation. Show how the migration handles old rows and mixed application versions. For an external side effect, explain how lost publication and duplicate delivery are recovered.

## Primary references

- [PostgreSQL: constraints](https://www.postgresql.org/docs/current/ddl-constraints.html)
- [PostgreSQL: transactions](https://www.postgresql.org/docs/current/tutorial-transactions.html)
- [PostgreSQL: transaction isolation](https://www.postgresql.org/docs/current/transaction-iso.html)
- [PostgreSQL: explicit locking](https://www.postgresql.org/docs/current/explicit-locking.html)
- [PostgreSQL: `EXPLAIN`](https://www.postgresql.org/docs/current/using-explain.html)
