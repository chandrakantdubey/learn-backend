"""SQL queries. Each constant is one query."""

ORDER_CUSTOMER = "SELECT o.id AS order_id, c.name AS customer FROM orders o JOIN customers c ON c.id = o.customer_id ORDER BY o.id"

CUSTOMERS_WITHOUT_ORDERS = "SELECT c.name FROM customers c LEFT JOIN orders o ON o.customer_id = c.id WHERE o.id IS NULL ORDER BY c.name"

ORDER_LINES = "SELECT p.name AS product, oi.qty FROM order_items oi JOIN products p ON p.id = oi.product_id WHERE oi.order_id = ? ORDER BY p.name"

PRODUCTS_NEVER_SOLD = "SELECT p.name FROM products p LEFT JOIN order_items oi ON oi.product_id = p.id WHERE oi.order_id IS NULL ORDER BY p.name"

CITY_ORDER_COUNTS = "SELECT c.city, COUNT(o.id) AS orders FROM customers c LEFT JOIN orders o ON o.customer_id = c.id GROUP BY c.city ORDER BY c.city"
