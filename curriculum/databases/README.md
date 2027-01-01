# Databases

Most backend bugs that lose money or data are database bugs: a missing constraint, a transaction boundary in the wrong place, a query built by string concatenation, a missing index that brings the site down at peak. This module teaches SQL through real queries, then the application side: repositories, injection, transactions, indexes and migrations.

## Ideas that hold in every language

- Let the database enforce integrity with `NOT NULL`, `UNIQUE`, `CHECK` and foreign keys. Application checks are not enough under concurrency.
- Always pass values as parameters. Never build SQL from user input.
- A transaction groups writes that must succeed or fail together. Keep it short and never call slow external services inside it.
- Conditional updates (`UPDATE ... WHERE balance >= ?`) prevent read-then-write races.
- Indexes follow queries: a composite index in the right column order can serve a filter and a sort at once. Read the query plan.
- Migrations are versioned, applied in order exactly once, and never edited after release.

*Figure: the application talks to the database through a repository that only uses parameters, inside transactions where writes belong together. Constraints and indexes live in the schema, changed only by migrations.*

```mermaid
flowchart LR
    H["handler"] --> REPO["repository<br>parameterized SQL only"]
    REPO --> TX["transaction<br>BEGIN ... COMMIT or ROLLBACK"]
    TX --> DB[("database")]
    DB --- CONS["constraints<br>NOT NULL, UNIQUE, CHECK, FK"]
    DB --- IDX["indexes follow the queries"]
    MIG["versioned migrations<br>applied in order, once"] --> DB
```

## Where languages differ

Node.js (`node:sqlite`) and Python (`sqlite3`) ship SQLite in the standard library, so both tracks have the full module. Go's standard library has `database/sql` but no driver, so the Go track covers the migration runner only. The SQL itself is the same everywhere.

## Lessons

<!-- generated:lessons -->
| Topic | Node.js | Python | Go |
|---|---|---|---|
| SELECT, WHERE, ORDER BY, LIMIT | [06.01](../../tracks/node/06-databases/01-select-filter-sort/README.md) | [06.01](../../tracks/python/06-databases/01-select-filter-sort/README.md) | not yet |
| Joins | [06.02](../../tracks/node/06-databases/02-joins/README.md) | [06.02](../../tracks/python/06-databases/02-joins/README.md) | not yet |
| Aggregation: GROUP BY, HAVING, subqueries | [06.03](../../tracks/node/06-databases/03-aggregation/README.md) | [06.03](../../tracks/python/06-databases/03-aggregation/README.md) | not yet |
| Schema design and constraints | [06.04](../../tracks/node/06-databases/04-schema-constraints/README.md) | [06.04](../../tracks/python/06-databases/04-schema-constraints/README.md) | not yet |
| The repository layer and SQL injection | [06.05](../../tracks/node/06-databases/05-repository-and-injection/README.md) | [06.05](../../tracks/python/06-databases/05-repository-and-injection/README.md) | not yet |
| Transactions | [06.06](../../tracks/node/06-databases/06-transactions/README.md) | [06.06](../../tracks/python/06-databases/06-transactions/README.md) | not yet |
| Indexes and EXPLAIN | [06.07](../../tracks/node/06-databases/07-indexes-and-explain/README.md) | [06.07](../../tracks/python/06-databases/07-indexes-and-explain/README.md) | not yet |
| Schema migrations | [06.08](../../tracks/node/06-databases/08-migrations/README.md) | [06.08](../../tracks/python/06-databases/08-migrations/README.md) | [06.08](../../tracks/go/06-databases/08-migrations/README.md) |
<!-- /generated:lessons -->

## Go deeper

[Data and transactions](../../guides/data-and-transactions.md), [storage engines](../../guides/storage-engines.md), [databases and SQL resources](../../docs/learning-resources/databases-and-sql.md), [SQL cheat sheet](../../docs/cheatsheets/sql.md), [interactive SQL practice](../../docs/learning-resources/interactive-practice.md).
