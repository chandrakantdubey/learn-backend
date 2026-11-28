# Relational data — projects

[Project index](README.md) · [Related module](../modules/06-databases.md) · [Course overview](../README.md)

These are original course projects. Code fragments are starting/reference implementations; complete the milestones and verify each acceptance test in your lab.

## Project A — Catalog analytics and sales reporting

**Lessons:** 114–164. Load the [PostgreSQL fixture](../modules/06-databases.md#lesson-120). Build a set of SQL reports: top products by price, category stock totals, customers without orders, paid order revenue and order totals with historical prices.

```sql
SELECT c.name,COUNT(p.id) AS products,COALESCE(SUM(p.stock),0) AS units
FROM categories c LEFT JOIN products p ON p.category_id=c.id
GROUP BY c.id,c.name ORDER BY c.id;

SELECT COALESCE(SUM(i.quantity::bigint*i.unit_price_cents),0) AS revenue_cents
FROM orders o JOIN order_items i ON i.order_id=o.id
WHERE o.status='paid';
```

**Expected:** stationery 2 products/70 units, home 2/14, empty 0/0; paid revenue 1150 cents. Add views or report SQL files, explain why COUNT(p.id) matters, and examine EXPLAIN for a filtered product query. **Acceptance:** results match fixture, empty categories retained, no duplicate totals, explicit deterministic order. Stretch: date range filter and top revenue category.

## Project B — Transactional inventory reservation

**Lessons:** 139–164. Build a reservation operation: reserve quantity for a product only when sufficient stock exists; record order and historical price atomically; reject duplicate client request IDs.

```sql
CREATE TABLE reservation (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id text NOT NULL UNIQUE,
  product_id bigint NOT NULL REFERENCES products(id),
  quantity integer NOT NULL CHECK(quantity>0),
  price_cents integer NOT NULL CHECK(price_cents>=0)
);
-- Within one transaction; bind $1=quantity, $2=product id.
UPDATE products SET stock=stock-$1
WHERE id=$2 AND stock >= $1 AND $1>0
RETURNING price_cents,stock;
```

In the same checked-out pg client transaction, insert reservation using returned price and request ID; rollback when no row updates or unique violation occurs. For duplicate request ID, return the original outcome only after verifying input matches; scope key by caller in authenticated service. **Acceptance:** stock 2 and two concurrent reservations of 2 → at most one commits; stock never negative; rollback restores stock; duplicate request does not decrement twice; historical price unchanged after price update. Stretch: add expiration/cancellation state and atomic restock; use consistent lock order for multiple products.

## Submission checklist

- [ ] Reproducible setup and run instructions
- [ ] Implementation covers the stated contract
- [ ] Happy-path and negative tests pass
- [ ] Known limitations and trade-offs documented
- [ ] Additional observations recorded in the relevant lesson's My notes
