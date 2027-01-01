# Joins

Data is split across tables to avoid duplication: an order stores `customer_id`, not the customer's name. A join recombines rows from two tables where a condition holds.

Schema and sample data: [`../seed.py`](../seed.py).

<!-- diagram:06-databases/02-joins -->
*Figure: an inner join keeps only customers with orders. A left join keeps every customer and fills missing orders with NULL, which is how you find customers who never ordered.*

```mermaid
flowchart LR
    subgraph Inner["customers JOIN orders"]
        direction TB
        I1["Ana + order 1"]
        I2["Ana + order 2"]
        I3["Bo + order 3"]
    end
    subgraph Left["customers LEFT JOIN orders"]
        direction TB
        L1["Ana + order 1"]
        L2["Ana + order 2"]
        L3["Bo + order 3"]
        L4["Eli + NULL<br>(never ordered)"]
    end
```
<!-- /diagram:06-databases/02-joins -->

## Concepts

```sql
-- INNER JOIN: only rows with a match on both sides
SELECT o.id, c.name FROM orders o JOIN customers c ON c.id = o.customer_id;

-- LEFT JOIN: every row from the left table; right columns are NULL when there is no match
SELECT c.name, o.id FROM customers c LEFT JOIN orders o ON o.customer_id = c.id;
```

- A customer with no orders disappears from an `INNER JOIN` and appears with `NULL` order columns in a `LEFT JOIN`.
- "Rows with no match" is a `LEFT JOIN ... WHERE right.id IS NULL` (an anti-join). `NOT IN (subquery)` is a trap when the subquery can return `NULL`: it then matches nothing.
- Put conditions on the right table of a `LEFT JOIN` in `ON`, not `WHERE`; a `WHERE` condition on the right table turns it back into an inner join.
- Table aliases (`o`, `c`) avoid ambiguity when both tables have an `id` column.
- Joining one-to-many multiplies rows: joining orders to their items returns one row per item.

## Your task

| constant | returns |
|---|---|
| `ORDER_CUSTOMER` | `order_id`, `customer` (name) for every order, by order id |
| `CUSTOMERS_WITHOUT_ORDERS` | `name` of customers who never ordered, alphabetical |
| `ORDER_LINES` | for the order id bound as `?`: `product`, `qty`, ordered by product name |
| `PRODUCTS_NEVER_SOLD` | `name` of products that appear in no order line, alphabetical |
| `CITY_ORDER_COUNTS` | `city`, `orders` (number of orders placed by customers in that city, counting `cancelled`; cities with none show `0`), by city. You need `GROUP BY`; see lesson 06.03 if unsure |

## Run

```bash
npm run py -- check 06.02
```

## Going deeper

[Data and transactions](../../../../guides/data-and-transactions.md).
