# Aggregation: GROUP BY, HAVING, subqueries

Aggregate functions (`COUNT`, `SUM`, `AVG`, `MIN`, `MAX`) collapse many rows into one. `GROUP BY` makes one result row per group.

Schema and sample data: [`../seed.py`](../seed.py).

## Concepts

```sql
SELECT p.category, SUM(oi.qty * oi.unit_price_cents) AS revenue_cents
FROM order_items oi
JOIN products p ON p.id = oi.product_id
JOIN orders o   ON o.id = oi.order_id
WHERE o.status <> 'cancelled'
GROUP BY p.category
HAVING revenue_cents > 1000
ORDER BY revenue_cents DESC;
```

- `WHERE` filters rows *before* grouping; `HAVING` filters groups *after* aggregation.
- Every selected column must be in `GROUP BY` or inside an aggregate. SQLite tolerates violations; PostgreSQL rejects them. Write it correctly anyway.
- `COUNT(*)` counts rows; `COUNT(col)` counts non-`NULL` values. After a `LEFT JOIN`, `COUNT(right.id)` gives `0` for unmatched rows while `COUNT(*)` gives `1`.
- To aggregate an aggregate (average order total), compute per-order totals in a subquery or CTE (`WITH totals AS (...) SELECT AVG(total) FROM totals`).
- `unit_price_cents` on the line is the price **at the time of the order**. Reports use it, not `products.price_cents`, because prices change.

## Your task

Cancelled orders are excluded from every query below except where stated.

| constant | returns |
|---|---|
| `REVENUE_BY_CATEGORY` | `category`, `revenue_cents`, highest revenue first |
| `ORDERS_PER_CUSTOMER` | `name`, `order_count` of non-cancelled orders, including `0` for customers with none; most orders first, then name |
| `BIG_SPENDERS` | `name`, `total_cents` for customers whose non-cancelled spending exceeds 4000 cents; highest first |
| `AVERAGE_ORDER_VALUE` | one row, `avg_cents`: the average order total, rounded to the nearest integer |
| `TOP_PRODUCT_PER_CATEGORY` | `category`, `name` of the product with the highest units sold in that category; ties broken by name. One row per category that has sales, by category |

## Run

```bash
npm run py -- check 06.03
```

## Going deeper

[Data and transactions](../../../../guides/data-and-transactions.md).
