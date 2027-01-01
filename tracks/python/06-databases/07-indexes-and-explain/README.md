# SQL indexes and `EXPLAIN QUERY PLAN`

> Python track only (no SQLite driver in Go's standard library). The [Node.js indexes lesson](../../../node/06-databases/07-indexes-and-explain/README.md) covers the same ideas, and the [storage engines guide](../../../../guides/storage-engines.md) explains B-trees.

Without an index, the database reads every row (a scan). With a B-tree index it jumps to the matching rows (a search). The plan tells you which one happened: `EXPLAIN QUERY PLAN SELECT ...` prints lines like `SEARCH orders USING INDEX idx_x (user_id=?)` or `SCAN orders`. Column **order** in a composite index matters: `(user_id, created_at)` serves `WHERE user_id = ? ORDER BY created_at DESC` with no separate sort.

<!-- diagram:06-databases/07-indexes-and-explain -->
*Figure: without an index the database reads every row and sorts them. A composite index on `(user_id, created_at)` jumps to one user's rows, already in date order, so no sort is needed.*

```mermaid
flowchart LR
    Q["WHERE user_id = 3<br>ORDER BY created_at DESC<br>LIMIT 10"] --> P{"Index on<br>(user_id, created_at)?"}
    P -- "no" --> S["SCAN orders (all rows)<br>then TEMP B-TREE for ORDER BY"]
    P -- "yes" --> I["SEARCH orders USING INDEX<br>read 10 entries backwards<br>no sort step"]
```
<!-- /diagram:06-databases/07-indexes-and-explain -->

## Schema (provided)

```sql
CREATE TABLE orders (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL,
                     status TEXT NOT NULL, created_at INTEGER NOT NULL);
```

`create_schema(conn)` and `explain(conn, sql, params)` (returns the plan text lines) are in `exercise.py`.

## Your task

`create_indexes(conn)` creates indexes so that, for a table with data:

1. `SELECT id FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 10` uses an index and has **no** `TEMP B-TREE` (no separate sort step).
2. `SELECT id FROM orders WHERE status = ?` uses an index.
3. Do not create more than two indexes (each index slows writes and takes space). Check with `SELECT COUNT(*) FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL`.
4. Calling `create_indexes` twice must not fail (`IF NOT EXISTS`).

## Run

```bash
npm run py -- check 06.07
```
