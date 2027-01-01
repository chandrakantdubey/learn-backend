# SQL queries with `sqlite3`

> This lesson exists only in the Python track. Go's standard library has no SQLite driver, and this course uses no dependencies. Go readers can practice the same SQL with the [Node.js database lessons](../../../node/06-databases/05-repository-and-injection/README.md) or the [SQL cheat sheet](../../../../docs/cheatsheets/sql.md).

Python ships `sqlite3`, so you can learn SQL with nothing to install. Two rules matter most: **always pass values as parameters** (`?`), never format them into the SQL string, and let the database enforce integrity with constraints instead of checking in application code.

## Schema (provided)

```sql
CREATE TABLE users  (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE);
CREATE TABLE orders (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
                     total_cents INTEGER NOT NULL CHECK (total_cents >= 0));
```

`create_schema(conn)` is already written in `exercise.py`.

## Your task

`Repo(conn)` where `conn` is a `sqlite3.Connection`:

- `add_user(name, email)` inserts a user and returns the new id. A duplicate email raises `DuplicateEmail` (catch `sqlite3.IntegrityError`). The email is stored lower-case, and lookups are case-insensitive.
- `find_by_email(email)` returns `{"id", "name", "email"}` or `None`. Use a parameter. The input `x' OR '1'='1` must find nothing.
- `add_order(user_id, total_cents)` inserts an order and returns its id. A missing user or a negative total must fail with `sqlite3.IntegrityError` (let the database enforce it; foreign keys need `PRAGMA foreign_keys = ON`, which `Repo.__init__` should set).
- `spend_by_user()` returns `[(name, total_cents_sum), ...]` for users who have orders, using a `JOIN` and `GROUP BY`, sorted by total descending, then name ascending.
- `big_spenders(min_total)` returns names of users whose summed orders are at least `min_total`, using `HAVING`, sorted by name.

## Run

```bash
npm run py -- check 06.05
```

Background: [SQL cheat sheet](../../../../docs/cheatsheets/sql.md), [data and transactions](../../../../guides/data-and-transactions.md).
