# SQL transactions: moving money safely

> Python track only (Go's standard library has no SQLite driver). See [data and transactions](../../../../guides/data-and-transactions.md) for the concepts, and the [Node.js transactions lesson](../../../node/06-databases/06-transactions/README.md) for the same exercise in JavaScript.

A transfer is two writes: debit one account, credit another. If the process dies between them, money disappears. A **transaction** makes both writes succeed together or not at all. `sqlite3` opens a transaction automatically before an `INSERT`, `UPDATE` or `DELETE`, and `with conn:` commits on success and rolls back on an exception.

## Schema (provided)

```sql
CREATE TABLE accounts (id TEXT PRIMARY KEY, balance_cents INTEGER NOT NULL CHECK (balance_cents >= 0));
CREATE TABLE ledger   (id INTEGER PRIMARY KEY, src TEXT NOT NULL, dst TEXT NOT NULL, amount_cents INTEGER NOT NULL);
```

## Your task

`transfer(conn, src, dst, amount_cents)`:

- `amount_cents` must be a positive `int`, otherwise `ValueError`. `src` and `dst` must differ, otherwise `ValueError`.
- Debit `src` and credit `dst`, and insert a `ledger` row, all in **one** transaction.
- If `src` or `dst` does not exist raise `UnknownAccount`. If `src` has too little money raise `InsufficientFunds`. In both cases **nothing** may change, including the debit when the destination is the missing one.
- Do the debit with a conditional update (`UPDATE ... WHERE id = ? AND balance_cents >= ?`) and check `cursor.rowcount`, so two concurrent transfers cannot both spend the same money (no read-then-write race).

## Run

```bash
npm run py -- check 06.06
```
