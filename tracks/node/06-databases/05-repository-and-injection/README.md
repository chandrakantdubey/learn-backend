# The repository layer and SQL injection

Handlers should not contain SQL. A repository is a small module that owns the queries for one table and exposes functions in domain terms (`findByEmail`), so SQL lives in one place, is parameterized in one place, and is replaceable in tests.

## SQL injection

```js
// VULNERABLE: the value becomes part of the statement
db.exec(`SELECT * FROM users WHERE email = '${email}'`);
// email = "x' OR '1'='1"   =>   SELECT * FROM users WHERE email = 'x' OR '1'='1'   (every row)
```

```js
// SAFE: statement and values travel separately
db.prepare('SELECT * FROM users WHERE email = ?').get(email);
```

## Concepts

- Bind **every** value with `?` (or `:name`). Escaping by hand is unreliable.
- Placeholders cannot stand in for identifiers (table/column names, `ASC/DESC`). For those, choose from an allow-list in code (lesson 05.03).
- `LIKE` patterns are values, but `%` and `_` inside the user's text still act as wildcards. If the user searches for `100%`, escape those characters and add `ESCAPE '\'`.
- Translate low-level errors at the boundary. A `UNIQUE` violation on email becomes a domain error the caller can map to `409`; do not leak the SQL message.
- A `StatementSync` can be prepared once and run many times; prepare in the repository factory.
- Always bound the result size: `list` takes `limit` and `offset`, with a cap.

## Your task

`createUserRepo(db)` over a table `users(id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL)` returns:

- `create({ email, name })` returns `{ id, email, name }`. If the email exists (any case) throw `EmailTakenError` (provided, `code === 'EMAIL_TAKEN'`). Other errors propagate unchanged.
- `findByEmail(email)` returns the user or `undefined` (case-insensitive).
- `findById(id)` returns the user or `undefined`.
- `search(term, { limit = 20 })` returns users whose `name` or `email` contains `term` literally (case-insensitive), ordered by `id`. `%` and `_` in `term` are literal characters. `limit` is clamped to `1..100`.
- `list({ limit = 20, offset = 0 })` ordered by `id`, with `limit` clamped to `1..100` and `offset` to `>= 0`.
- `remove(id)` returns `true` if a row was deleted.

Returned rows must be plain objects (not the driver's null-prototype rows) so they compare equal to `{ id, email, name }` literals.

## Run

```bash
npm run check -- 06.05
```

## Going deeper

[Data and transactions](../../../../guides/data-and-transactions.md).
