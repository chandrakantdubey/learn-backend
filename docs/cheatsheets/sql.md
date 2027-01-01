# SQL cheat sheet (SQLite and PostgreSQL)

## Query shape

```sql
SELECT   c.city, COUNT(*) AS orders, SUM(o.total_cents) AS revenue
FROM     orders o
JOIN     customers c ON c.id = o.customer_id
WHERE    o.status <> 'cancelled'
GROUP BY c.city
HAVING   COUNT(*) > 1
ORDER BY revenue DESC, c.city
LIMIT    10 OFFSET 20;
```

Logical order: `FROM` / `JOIN`, `WHERE`, `GROUP BY`, `HAVING`, `SELECT`, `DISTINCT`, `ORDER BY`, `LIMIT`.

## Joins

| Join | Rows |
|---|---|
| `INNER JOIN` | only matches |
| `LEFT JOIN` | all left rows, `NULL`s on the right when no match |
| `RIGHT JOIN` / `FULL JOIN` | PostgreSQL (SQLite 3.39+) |
| `CROSS JOIN` | every pair |

Anti-join: `LEFT JOIN b ON ... WHERE b.id IS NULL`. Put filters on the right table in `ON`, not `WHERE`.

## NULL

`NULL = NULL` is not true. Use `IS NULL`, `IS NOT NULL`, `COALESCE(x, default)`. `COUNT(*)` counts rows; `COUNT(col)` skips `NULL`s. `NOT IN (subquery)` returns nothing if the subquery yields a `NULL`; prefer `NOT EXISTS`.

## Aggregates, windows, CTEs

```sql
WITH totals AS (SELECT customer_id, SUM(total_cents) AS spent FROM orders GROUP BY customer_id)
SELECT customer_id, spent,
       RANK() OVER (ORDER BY spent DESC) AS rank,
       spent * 1.0 / SUM(spent) OVER () AS share
FROM totals;
```

Window functions: `ROW_NUMBER`, `RANK`, `LAG`, `LEAD`, `SUM() OVER (PARTITION BY ... ORDER BY ...)`.

## Writing data

```sql
INSERT INTO t (a, b) VALUES (?, ?);
INSERT INTO t (id, n) VALUES (1, 1) ON CONFLICT (id) DO UPDATE SET n = n + 1;   -- upsert
UPDATE stock SET qty = qty - ? WHERE id = ? AND qty >= ?;                        -- check and decrement atomically
DELETE FROM t WHERE id = ?;
INSERT ... RETURNING id;                                                         -- PostgreSQL, SQLite 3.35+
```

## Schema

```sql
CREATE TABLE users (
  id INTEGER PRIMARY KEY,                       -- PostgreSQL: BIGINT GENERATED ALWAYS AS IDENTITY
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'admin')),
  org_id INTEGER NOT NULL REFERENCES orgs(id) ON DELETE CASCADE
);
CREATE INDEX users_org ON users (org_id);       -- foreign keys are not indexed automatically
```

## Transactions

```sql
BEGIN;            -- SQLite: BEGIN IMMEDIATE for write transactions
...
COMMIT;           -- or ROLLBACK;
SAVEPOINT sp; ... ROLLBACK TO sp; RELEASE sp;
```

PostgreSQL: `SELECT ... FOR UPDATE` locks rows; `SET TRANSACTION ISOLATION LEVEL SERIALIZABLE` for strongest guarantees (retry on serialization failure).

## Performance

```sql
EXPLAIN QUERY PLAN SELECT ...;          -- SQLite
EXPLAIN (ANALYZE, BUFFERS) SELECT ...;  -- PostgreSQL
```

- Composite index `(a, b, c)` serves filters on `a`, `a,b`, `a,b,c`, not `b` alone. Equality columns first, then the sort column.
- A function on a column defeats a plain index; index the expression.
- `OFFSET n` scans and discards `n` rows; prefer keyset pagination (`WHERE id > ? ORDER BY id LIMIT ?`).

## Injection

Bind values (`?` or `$1`). Identifiers (table and column names, `ASC`/`DESC`) cannot be bound; choose them from an allow-list in code. See [lesson 06.05](../../tracks/node/06-databases/05-repository-and-injection).

## SQLite and PostgreSQL differences

| Topic | SQLite | PostgreSQL |
|---|---|---|
| types | dynamic ("type affinity") | strict |
| foreign keys | off unless `PRAGMA foreign_keys = ON` | always on |
| auto id | `INTEGER PRIMARY KEY` | identity columns |
| string concat | `\|\|` | `\|\|` |
| case-insensitive `LIKE` | default for ASCII | use `ILIKE` |
| booleans | integers 0/1 | `BOOLEAN` |
| date/time | text, integer or real | `timestamptz` |
