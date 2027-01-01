# Indexes and EXPLAIN

Without an index the database reads every row to answer a `WHERE` (a table scan). With a B-tree index on the filtered column it jumps to the matching rows. The cost: every `INSERT`/`UPDATE`/`DELETE` also maintains each index, and indexes use disk and memory. Add the indexes your queries need, no more.

<!-- diagram:06-databases/07-indexes-and-explain -->
*Figure: without an index the database reads every row and sorts them. A composite index on `(user_id, created_at)` jumps to one user's rows, already in date order, so no sort is needed.*

```mermaid
flowchart LR
    Q["WHERE user_id = 3<br>ORDER BY created_at DESC<br>LIMIT 10"] --> P{"Index on<br>(user_id, created_at)?"}
    P -- "no" --> S["SCAN orders (all rows)<br>then TEMP B-TREE for ORDER BY"]
    P -- "yes" --> I["SEARCH orders USING INDEX<br>read 10 entries backwards<br>no sort step"]
```
<!-- /diagram:06-databases/07-indexes-and-explain -->

## Reading a plan

```sql
EXPLAIN QUERY PLAN SELECT * FROM events WHERE user_id = 7;
-- SCAN events                                      <- reads every row
-- SEARCH events USING INDEX idx_user (user_id=?)   <- uses an index
```

PostgreSQL's `EXPLAIN (ANALYZE, BUFFERS)` plays the same role and also shows real timings. Always look at the plan; do not guess.

## Concepts

- **Composite index order matters.** An index on `(a, b, c)` serves filters on `a`, on `a,b`, and on `a,b,c`. It does not serve a filter on `b` alone (the leading column is missing).
- Equality columns first, then the sort/range column. For `WHERE user_id = ? AND type = ? ORDER BY created_at DESC LIMIT 10`, the index `(user_id, type, created_at)` returns rows already in order, so no sort step (`USE TEMP B-TREE FOR ORDER BY`) is needed and the `LIMIT` stops early.
- A function on the column defeats a plain index: `WHERE lower(email) = ?` cannot use an index on `email`. Index the expression: `CREATE INDEX ... ON t (lower(email))`.
- A low-selectivity column (a boolean) is a poor index alone. A `UNIQUE` constraint creates an index automatically.
- Foreign key columns are not indexed automatically (in both SQLite and PostgreSQL). Joins and cascading deletes on them need one.

## Your task

The table:

```sql
events(id INTEGER PRIMARY KEY, user_id INTEGER, type TEXT, actor_email TEXT, created_at TEXT)
```

with 20,000 rows. Write `indexes` (a SQL script of `CREATE INDEX` statements) so that:

1. `SELECT * FROM events WHERE user_id = ?` uses an index.
2. `SELECT id FROM events WHERE user_id = ? AND type = ? ORDER BY created_at DESC LIMIT 10` uses an index **and** has no temp b-tree sort.
3. `SELECT id FROM events WHERE lower(actor_email) = ?` uses an index.

Use at most **2** indexes in total.

## Run

```bash
npm run check -- 06.07
```

## Going deeper

[Data and transactions](../../../../guides/data-and-transactions.md).
