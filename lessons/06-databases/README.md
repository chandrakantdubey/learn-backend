# 06 Databases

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
import('./lessons/06-databases/seed.mjs').then(({ seededDb }) => {
  const db = seededDb();
  console.table(db.prepare('SELECT * FROM products').all());
});"
```
