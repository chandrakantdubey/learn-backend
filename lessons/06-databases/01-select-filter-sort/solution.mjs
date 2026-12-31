export const inStockProducts = 'SELECT name, price_cents FROM products WHERE stock > 0 ORDER BY price_cents DESC';
export const berlinOrParisCustomers = "SELECT name FROM customers WHERE city IN ('Berlin', 'Paris') ORDER BY name";
export const cheapestThree = 'SELECT name FROM products ORDER BY price_cents ASC, name ASC LIMIT 3';
export const nameContains = "SELECT name FROM products WHERE name LIKE '%' || ? || '%' ORDER BY name";
export const distinctCities = 'SELECT DISTINCT city FROM customers ORDER BY city';
