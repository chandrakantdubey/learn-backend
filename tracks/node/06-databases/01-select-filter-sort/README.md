# SELECT, WHERE, ORDER BY, LIMIT

A relational database stores rows in tables. `SELECT` chooses columns, `WHERE` chooses rows, `ORDER BY` fixes the order and `LIMIT` bounds the result. Without `ORDER BY` the row order is unspecified, even if it looks stable today.

Schema and sample data: [`../seed.mjs`](../seed.mjs).

## Concepts

```sql
SELECT name, price_cents
FROM products
WHERE category = 'home' AND stock > 0
ORDER BY price_cents DESC, name ASC
LIMIT 3;
```

- Evaluation order is `FROM`, `WHERE`, `SELECT`, `ORDER BY`, `LIMIT`. A column alias defined in `SELECT` is usable in `ORDER BY` but not in `WHERE`.
- `IN (...)` is shorthand for several `OR`s. `NULL` never equals anything, even `NULL`: use `IS NULL` / `IS NOT NULL`.
- `LIKE` matches patterns: `%` any run of characters, `_` one character. In SQLite it is case-insensitive for ASCII.
- **Never build SQL by concatenating user input.** Use placeholders: `WHERE name LIKE '%' || ? || '%'`. The driver sends the value separately from the statement, so it cannot change the query's structure.
- Money is stored as integer cents. Floating point cannot represent `0.10` exactly.

## Your task

Each export in `exercise.mjs` is a SQL string. Write the queries.

| export | returns |
|---|---|
| `inStockProducts` | `name`, `price_cents` of products with `stock > 0`, most expensive first |
| `berlinOrParisCustomers` | `name` of customers in Berlin or Paris, alphabetical |
| `cheapestThree` | `name` of the 3 cheapest products (ties broken by name) |
| `nameContains` | `name` of products whose name contains the bound parameter `?`, alphabetical |
| `distinctCities` | each `city` once, alphabetical |

## Run

```bash
npm run check -- 06.01
```

## Going deeper

[Data and transactions](../../../../guides/data-and-transactions.md).
