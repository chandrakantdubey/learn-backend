# Transactions

A transaction groups statements so they all take effect or none do. Without one, a crash or error between "debit account A" and "credit account B" destroys money.

## ACID in practice

- **Atomic**: all or nothing. `ROLLBACK` undoes every statement since `BEGIN`.
- **Consistent**: constraints (`CHECK`, foreign keys) hold at commit.
- **Isolated**: concurrent transactions do not see each other's half-done work (the exact guarantees depend on the isolation level).
- **Durable**: after `COMMIT` returns, the data survives a crash.

## Concepts

- Keep transactions short. Never do network calls inside one: a slow HTTP request holds locks for its whole duration.
- Read-then-write is a race: two requests both read `stock = 1`, both decide it is enough, both decrement. Prefer one conditional statement that checks and writes atomically:
  ```sql
  UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?
  ```
  Then check `changes`: `0` means the condition failed.
- SQLite: `BEGIN IMMEDIATE` takes the write lock up front, so a transaction that will write fails fast instead of deadlocking on lock upgrade. PostgreSQL equivalents are `SELECT ... FOR UPDATE`, `SERIALIZABLE`, or the single conditional `UPDATE` above.
- Nesting is done with savepoints: `SAVEPOINT name`, `RELEASE name`, `ROLLBACK TO name`. A failed inner step can be undone without abandoning the outer transaction.

## Your task

In `exercise.mjs`:

1. `withTransaction(db, fn)` runs `fn()` inside a transaction and returns its result.
   - Outermost call: `BEGIN IMMEDIATE`, `COMMIT` on success, `ROLLBACK` and rethrow if `fn` throws.
   - Nested call (inside another `withTransaction` on the same `db`): use a savepoint; if the inner `fn` throws, roll back to the savepoint, release it and rethrow, leaving the outer transaction usable.
   - If `fn` returns a promise, throw `TypeError`: `node:sqlite` is synchronous and a transaction must not span an `await`.
2. `transfer(db, fromId, toId, cents)` on `accounts(id INTEGER PRIMARY KEY, balance_cents INTEGER NOT NULL CHECK (balance_cents >= 0))`, atomically moving money. Throw an `Error` with `code`:
   - `INVALID_AMOUNT` unless `cents` is a positive integer, or when `fromId === toId`;
   - `ACCOUNT_NOT_FOUND` if either account is missing (nothing may change, even if the debit already ran);
   - `INSUFFICIENT_FUNDS` if the source balance is too low.
3. `placeOrder(db, customerId, items)` on the shop database from `seed.mjs`; `items` is `[{ productId, qty }]`. In one transaction: insert an `orders` row (`status = 'paid'`, `created_at = '2024-07-01'`), insert one `order_items` row per item with the product's current price, and decrement stock using one conditional `UPDATE` per item. Return `{ orderId, totalCents }`. If any item is out of stock throw `Error` with `code: 'OUT_OF_STOCK'` and leave no trace (no order row, no stock change for the earlier items). `UNKNOWN_PRODUCT` for a missing product; `EMPTY_ORDER` for no items.

## Run

```bash
npm run check -- 06.06
```

## Going deeper

[Data and transactions](../../../../guides/data-and-transactions.md).
