"""SQL queries. Each constant is one query."""

IN_STOCK_PRODUCTS = "SELECT name, price_cents FROM products WHERE stock > 0 ORDER BY price_cents DESC"

BERLIN_OR_PARIS_CUSTOMERS = "SELECT name FROM customers WHERE city IN ('Berlin', 'Paris') ORDER BY name"

CHEAPEST_THREE = "SELECT name FROM products ORDER BY price_cents ASC, name ASC LIMIT 3"

NAME_CONTAINS = "SELECT name FROM products WHERE name LIKE '%' || ? || '%' ORDER BY name"

DISTINCT_CITIES = "SELECT DISTINCT city FROM customers ORDER BY city"
