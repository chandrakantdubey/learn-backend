-- Expected inventory value 43500 cents; empty category must remain.
SELECT c.name,COUNT(p.id) AS products,COALESCE(SUM(p.stock),0) AS units
FROM categories c LEFT JOIN products p ON p.category_id=c.id
GROUP BY c.id,c.name ORDER BY c.id;
SELECT SUM(price_cents::bigint*stock) AS inventory_value FROM products;
SELECT name FROM products WHERE price_cents>(SELECT AVG(price_cents) FROM products);
-- One atomic reservation statement inside a rollback-only learning transaction.
BEGIN;
WITH updated AS (
  UPDATE products SET stock=stock-2 WHERE id=1 AND stock>=2
  RETURNING id,price_cents
)
INSERT INTO reservations(product_id,request_id,quantity,price_cents)
SELECT id,'practice-001',2,price_cents FROM updated
RETURNING id,product_id,quantity;
SELECT stock FROM products WHERE id=1; -- 18
ROLLBACK;
SELECT stock FROM products WHERE id=1; -- 20
