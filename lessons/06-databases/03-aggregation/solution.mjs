export const revenueByCategory = `
SELECT p.category, SUM(oi.qty * oi.unit_price_cents) AS revenue_cents
FROM order_items oi
JOIN products p ON p.id = oi.product_id
JOIN orders o ON o.id = oi.order_id
WHERE o.status <> 'cancelled'
GROUP BY p.category
ORDER BY revenue_cents DESC`;

export const ordersPerCustomer = `
SELECT c.name, COUNT(o.id) AS order_count
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id AND o.status <> 'cancelled'
GROUP BY c.id
ORDER BY order_count DESC, c.name`;

export const bigSpenders = `
SELECT c.name, SUM(oi.qty * oi.unit_price_cents) AS total_cents
FROM customers c
JOIN orders o ON o.customer_id = c.id AND o.status <> 'cancelled'
JOIN order_items oi ON oi.order_id = o.id
GROUP BY c.id
HAVING total_cents > 4000
ORDER BY total_cents DESC`;

export const averageOrderValue = `
WITH totals AS (
  SELECT o.id, SUM(oi.qty * oi.unit_price_cents) AS total
  FROM orders o JOIN order_items oi ON oi.order_id = o.id
  WHERE o.status <> 'cancelled'
  GROUP BY o.id
)
SELECT CAST(ROUND(AVG(total)) AS INTEGER) AS avg_cents FROM totals`;

export const topProductPerCategory = `
WITH units AS (
  SELECT p.category, p.name, SUM(oi.qty) AS sold
  FROM order_items oi
  JOIN products p ON p.id = oi.product_id
  JOIN orders o ON o.id = oi.order_id
  WHERE o.status <> 'cancelled'
  GROUP BY p.id
),
ranked AS (
  SELECT category, name, ROW_NUMBER() OVER (PARTITION BY category ORDER BY sold DESC, name) AS rn
  FROM units
)
SELECT category, name FROM ranked WHERE rn = 1 ORDER BY category`;
