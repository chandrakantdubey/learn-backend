# Databases and SQL

Most backend correctness lives in the database: constraints, transactions and indexes. Learn SQL well enough to let the database enforce invariants, and to read a query plan before you guess about performance.

## What to learn, in order

1. Relational model and SQL: `SELECT`, joins, aggregation, subqueries and CTEs, window functions, `NULL` semantics.
2. Schema design: keys, normalization, constraints (`NOT NULL`, `UNIQUE`, `CHECK`, foreign keys), choosing types, storing money and time.
3. Writes: inserts, upserts, `RETURNING`, bulk loading, soft versus hard deletes.
4. Transactions: atomicity, isolation levels and their anomalies, locks, `SELECT ... FOR UPDATE`, deadlocks, retries.
5. Indexes: B-tree, composite and covering indexes, partial and expression indexes, reading `EXPLAIN`, why a query ignores an index.
6. Application access: parameterized queries, connection pooling, repositories, ORMs and their costs, N+1 queries.
7. Evolution: migrations, expand-and-contract, backfills, online schema changes, backups and restore tests.
8. Beyond one node: replication and replica lag, partitioning, read/write splitting, other data models (document, key-value, graph, time series) and when each fits.

## Official documentation

- [PostgreSQL tutorial](https://www.postgresql.org/docs/current/tutorial.html), [constraints](https://www.postgresql.org/docs/current/ddl-constraints.html), [transaction isolation](https://www.postgresql.org/docs/current/transaction-iso.html), [explicit locking](https://www.postgresql.org/docs/current/explicit-locking.html), [`EXPLAIN`](https://www.postgresql.org/docs/current/using-explain.html), [indexes](https://www.postgresql.org/docs/current/indexes.html).
- [SQLite documentation](https://www.sqlite.org/docs.html), [query planner](https://www.sqlite.org/queryplanner.html), [foreign keys](https://www.sqlite.org/foreignkeys.html), [transactions](https://www.sqlite.org/lang_transaction.html), [when to use SQLite](https://www.sqlite.org/whentouse.html).
- [Node.js `node:sqlite`](https://nodejs.org/api/sqlite.html).

## Interactive practice

- [SQLBolt](https://sqlbolt.com/): short interactive lessons.
- [pgexercises](https://pgexercises.com/): PostgreSQL exercises with a real schema.
- [SQL Murder Mystery](https://mystery.knightlab.com/): learn by investigating.
- [Mode SQL tutorial](https://www.thoughtspot.com/sql-tutorial) and [Modern SQL](https://modern-sql.com/) (features beyond SQL-92: windows, CTEs, lateral joins).
- [explain.dalibo.com](https://explain.dalibo.com/): paste a PostgreSQL plan and read it visually.

## Books and long reads

- [Use The Index, Luke](https://use-the-index-luke.com/): how indexes work and how to design them, free online.
- [Designing Data-Intensive Applications](https://dataintensive.net/) (Martin Kleppmann): chapters on data models, storage, replication, partitioning and transactions.
- [Hermitage](https://github.com/ept/hermitage): the same isolation anomalies tested against many databases.
- [Jepsen: consistency models](https://jepsen.io/consistency): a map of isolation and consistency guarantees.
- [Online migrations at scale](https://stripe.com/blog/online-migrations) (Stripe) and [gh-ost](https://github.com/github/gh-ost) (GitHub's online schema migration tool).
- [How Figma's databases team lived to tell the scale](https://www.figma.com/blog/how-figmas-databases-team-lived-to-tell-the-scale/), [Sharding Postgres at Notion](https://www.notion.com/blog/sharding-postgres-at-notion), [How Discord stores trillions of messages](https://discord.com/blog/how-discord-stores-trillions-of-messages): real scaling decisions with their reasons.

## Videos

- [CMU Intro to Database Systems (Andy Pavlo)](https://www.youtube.com/@CMUDatabaseGroup): a complete university course on YouTube; course site with slides and notes at [15445.courses.cs.cmu.edu](https://15445.courses.cs.cmu.edu/).
- [Database Storage I](https://www.youtube.com/watch?v=1D81vXw2T_w) (CMU 15-445): pages, tuples and how data sits on disk.

## Practice in this repository

- Lessons: [module 06 (databases)](../../curriculum/databases/README.md): joins, aggregation, constraints, injection-safe repositories, transactions, indexes and `EXPLAIN`, migrations.
- Guide: [data and transactions](../../guides/data-and-transactions.md).
- Projects: [reservation-api](../../projects/reservation-api/README.md), [auth-service](../../projects/auth-service/README.md), [order-book](../../projects/order-book/README.md), [billing](../../projects/billing/README.md).
- Cheat sheet: [SQL](../cheatsheets/sql.md).
