# 06 Databases

The Node.js lessons for the shared [Databases module](../../../curriculum/databases/README.md).

Lessons use SQLite through Node's built-in `node:sqlite` module, so there is nothing to install. SQLite supports the same SQL concepts you meet in PostgreSQL (joins, aggregation, constraints, transactions, indexes, `EXPLAIN`); a few types and functions differ, and the lessons call those out.

`seed.mjs` defines the shop used by lessons 01-03 and 06:

```text
customers(id, name, city, created_at)
products(id, name, category, price_cents, stock)
orders(id, customer_id, status, created_at)        status: paid | shipped | cancelled
order_items(order_id, product_id, qty, unit_price_cents)
```

To explore interactively:

```bash
node --no-warnings -e "
import('./tracks/node/06-databases/seed.mjs').then(({ seededDb }) => {
  const db = seededDb();
  console.table(db.prepare('SELECT * FROM products').all());
});"
```

## Lessons

<!-- generated:lessons -->
| Lesson | Run |
|---|---|
| [06.01 SELECT, WHERE, ORDER BY, LIMIT](01-select-filter-sort/README.md) | `npm run node -- check 06.01` |
| [06.02 Joins](02-joins/README.md) | `npm run node -- check 06.02` |
| [06.03 Aggregation: GROUP BY, HAVING, subqueries](03-aggregation/README.md) | `npm run node -- check 06.03` |
| [06.04 Schema design and constraints](04-schema-constraints/README.md) | `npm run node -- check 06.04` |
| [06.05 The repository layer and SQL injection](05-repository-and-injection/README.md) | `npm run node -- check 06.05` |
| [06.06 Transactions](06-transactions/README.md) | `npm run node -- check 06.06` |
| [06.07 Indexes and EXPLAIN](07-indexes-and-explain/README.md) | `npm run node -- check 06.07` |
| [06.08 Schema migrations](08-migrations/README.md) | `npm run node -- check 06.08` |
<!-- /generated:lessons -->
