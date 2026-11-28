# 06 — Databases

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md)

51 lessons. Each lesson includes its explanation, worked example, result, practice and any associated project material. Use a disposable lab; **My notes** is for your own observations.

### Lesson 114

**Intro**

**Explanation.** Databases provide persistent queryable state; choose data models and constraints based on access patterns and invariants.

**Practice / apply.** Design a simple product catalog and explain why an in-memory array cannot provide durable storage.

#### Worked example

```text
Product catalog needs unique product IDs, nonnegative inventory and durable order history.
```

**Expected result / takeaway:** Storage must enforce invariants even after a crash or concurrent writes.

**My notes:**

## Introduction to Databases

### Lesson 115

**Introduction to Databases**

**Explanation.** A database organizes records and exposes a query or access interface; transactions and constraints support consistency.

**Practice / apply.** List the invariants a user/order system must preserve after a crash.

#### Worked example

```text
Customer(id,email) → Order(id,customer_id) → OrderItem(order_id,product_id,quantity).
```

**Expected result / takeaway:** A persistent database provides structured queries, constraints and transactional updates.

**My notes:**

### Lesson 116

**SQL vs NoSQL**

**Explanation.** Relational databases organize tables with relationships and SQL; NoSQL describes several models with different access and consistency trade-offs.

**Practice / apply.** Compare PostgreSQL joins with a document containing embedded order items; consider update frequency.

#### Worked example

```text
Relational: join normalized orders and customers. Document: store an order with embedded line items and an explicit customer reference.
```

**Expected result / takeaway:** Choose based on access patterns and invariants, not the label SQL/NoSQL.

#### 1. Choosing a data model

A relational database organizes data into tables with keys, types, constraints and transactions. Document stores organize nested documents; key-value stores optimize key access; other models include graph and wide-column storage. Choose based on invariants, access paths, query flexibility and scaling, not a simplistic SQL-versus-NoSQL performance claim. Managed databases reduce operational burden but still require schema design, access control, backup testing and capacity planning.

This lab targets PostgreSQL. Run it in an isolated database; never run destructive examples against production. In a local PostgreSQL installation, create a dedicated course database and connect with psql. Alternatively use the Docker Compose lab in Module 11.

**My notes:**

### Lesson 117

**Developing with Databases**

**Explanation.** Application code uses a driver, connection pool and parameterized queries. Migrations evolve schema reproducibly.

**Practice / apply.** Draw app → pool → database; explain why one connection per HTTP request can exhaust limits.

#### Worked example

```js
const result=await pool.query('SELECT id,name FROM products WHERE id=$1',[1]);console.log(result.rows[0]);
```

**Expected result / takeaway:** A driver binds values separately; pool connections are reused across requests.

**My notes:**

### Lesson 118

**Managed vs Self-hosted**

**Explanation.** Managed databases outsource many operational tasks; self-hosting offers control but requires backups, patching, monitoring and recovery.

**Practice / apply.** Compare cost and responsibility for a small production PostgreSQL deployment.

#### Worked example

```text
Managed database: provider operates infrastructure; team still owns schema, access, backup recovery and query performance. Self-hosted: team additionally handles patching and HA.
```

**Expected result / takeaway:** Compare operational cost and recovery requirements, not only instance price.

**My notes:**

## Fundamentals of SQL

### Lesson 119

**Introduction to SQL**

**Explanation.** SQL is a declarative language: specify the result rather than a procedural scan. The optimizer chooses an execution plan.

**Practice / apply.** Read SELECT name FROM products WHERE price > 10; identify projection and predicate.

#### Worked example

```sql
SELECT name FROM products WHERE stock > 10;
```

**Expected result / takeaway:** Notebook and Pen in the chapter fixture; SQL describes desired rows rather than a procedural scan.

**My notes:**

### Lesson 120

**Project setup**

**Explanation.** Use a disposable database and reproducible fixtures. SQL dialects and type behavior vary.

**Practice / apply.** Create a products table with id, name, price and category; insert a few rows.

#### Worked example

```bash
createdb backend_course; psql -d backend_course -f schema.sql
```

**Expected result / takeaway:** The disposable PostgreSQL database contains the schema and fixtures below. Run once on a clean database.

#### 2. Reproducible schema and fixtures

Save and execute this as schema.sql in the disposable database.

```sql
CREATE TABLE categories (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  name text NOT NULL UNIQUE
);
CREATE TABLE products (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  category_id bigint NOT NULL REFERENCES categories(id),
  name text NOT NULL,
  price_cents integer NOT NULL CHECK (price_cents >= 0),
  stock integer NOT NULL CHECK (stock >= 0),
  UNIQUE(category_id, name)
);
CREATE TABLE customers (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  email text NOT NULL UNIQUE,
  name text NOT NULL
);
CREATE TABLE orders (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  customer_id bigint NOT NULL REFERENCES customers(id),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','paid','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE order_items (
  order_id bigint NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id bigint NOT NULL REFERENCES products(id),
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price_cents integer NOT NULL CHECK (unit_price_cents >= 0),
  PRIMARY KEY (order_id, product_id)
);
CREATE INDEX orders_customer_idx ON orders(customer_id);
CREATE INDEX products_category_price_idx ON products(category_id, price_cents);
CREATE INDEX order_items_product_idx ON order_items(product_id);

INSERT INTO categories(name) VALUES ('stationery'), ('home'), ('empty');
INSERT INTO products(category_id,name,price_cents,stock) VALUES
  (1,'Notebook',500,20),(1,'Pen',150,50),
  (2,'Mug',1200,10),(2,'Lamp',3500,4);
INSERT INTO customers(email,name) VALUES
  ('ana@example.test','Ana'),('dev@example.test','Dev'),('lee@example.test','Lee');
INSERT INTO orders(customer_id,status) VALUES (1,'paid'),(2,'pending');
INSERT INTO order_items(order_id,product_id,quantity,unit_price_cents)
VALUES (1,1,2,500),(1,2,1,150),(2,3,1,1200);
```

Primary keys identify rows; foreign keys protect references; NOT NULL forbids absent values; UNIQUE protects identity; CHECK enforces row-level conditions. Store money in integer minor units or a suitable fixed-precision decimal. Do not store current product price as the only source of historical order totals; order_items captures price at purchase.

```mermaid
erDiagram
 CATEGORIES ||--o{ PRODUCTS : contains
 CUSTOMERS ||--o{ ORDERS : places
 ORDERS ||--o{ ORDER_ITEMS : contains
 PRODUCTS ||--o{ ORDER_ITEMS : references
```

**My notes:**

### Lesson 121

**SELECT all**

**Explanation.** SELECT * retrieves all columns; explicit projection is safer for contracts and can reduce transfer.

**Practice / apply.** SELECT * FROM products; compare output with SELECT id,name FROM products.

#### Worked example

```sql
SELECT * FROM products ORDER BY id;
```

**Expected result / takeaway:** Four fixture rows; explicit order makes the output reproducible.

#### 3. SQL fundamentals: query patterns and expected results

```sql
SELECT * FROM products;
SELECT name,price_cents AS price FROM products ORDER BY id;
SELECT name FROM products WHERE price_cents >= 500 ORDER BY id;
-- Notebook, Mug, Lamp
SELECT name FROM products WHERE price_cents <> 500 ORDER BY id;
-- Pen, Mug, Lamp
SELECT name FROM products WHERE name NOT LIKE 'P%' ORDER BY id;
-- Notebook, Mug, Lamp
SELECT name FROM products WHERE price_cents BETWEEN 150 AND 500 ORDER BY id;
-- Notebook, Pen (both bounds included)
SELECT name FROM products
 WHERE (category_id=1 OR category_id=2) AND stock>=20 ORDER BY id;
-- Notebook, Pen
SELECT name FROM products WHERE category_id IN (1,2)
 ORDER BY price_cents DESC,id LIMIT 2;
-- Lamp, Mug
```

Without ORDER BY, row order is unspecified. LIMIT is deterministic only with stable ordering including a tie-breaker. For cursor pagination, use a predicate such as id > last_id and ORDER BY id LIMIT 20. Avoid interpolating user values into SQL.

SQL uses three-valued logic: TRUE, FALSE and UNKNOWN. WHERE accepts only TRUE. The expression NULL = NULL is UNKNOWN; use IS NULL or IS NOT NULL. NOT IN with a NULL in its candidate set can return no rows unexpectedly; NOT EXISTS often expresses the desired anti-join more reliably.

```sql
SELECT COUNT(*) AS products, SUM(stock) AS units,
       MIN(price_cents),MAX(price_cents),AVG(price_cents)
FROM products;
-- products=4, units=84, min=150, max=3500, avg=1337.5
SELECT category_id, COUNT(*) AS products, AVG(price_cents) AS avg_price
FROM products
GROUP BY category_id
HAVING COUNT(*) >= 2
ORDER BY category_id;
-- category 1: 2 products, avg 325; category 2: 2 products, avg 2350
```

Logical query processing is approximately FROM/JOIN, WHERE, GROUP BY, HAVING, SELECT, ORDER BY, LIMIT. Optimizers can rearrange physical execution while preserving semantics.

**My notes:**

### Lesson 122

**Selecting columns**

**Explanation.** Projection selects columns and can alias expressions. Explicit names prevent accidental sensitive-field disclosure.

**Practice / apply.** SELECT name AS product_name, price FROM products;

#### Worked example

```sql
SELECT name,price_cents AS price FROM products ORDER BY id;
```

**Expected result / takeaway:** Only two columns are returned; alias names the output price.

**My notes:**

### Lesson 123

**WHERE clause**

**Explanation.** WHERE filters individual rows using predicates. NULL produces UNKNOWN in most comparisons and does not pass WHERE.

**Practice / apply.** SELECT * FROM products WHERE category = 'books'; compare IS NULL.

#### Worked example

```sql
SELECT name FROM products WHERE category_id=1 ORDER BY id;
```

**Expected result / takeaway:** Notebook and Pen; WHERE filters rows before projection.

**My notes:**

### Lesson 124

**Numerical filtering**

**Explanation.** Numeric predicates support >, >=, <, <= and =. Store money using fixed-point numeric types or integer minor units.

**Practice / apply.** SELECT * FROM products WHERE price >= 100 AND price < 200;

#### Worked example

```sql
SELECT name FROM products WHERE price_cents>=1000 AND price_cents<2000;
```

**Expected result / takeaway:** Mug; numeric bounds compare values rather than lexicographic text.

**My notes:**

### Lesson 125

**Not equal**

**Explanation.** <> is standard SQL not-equal; != works in many engines. NULL is not equal or unequal to a value without explicit IS NULL logic.

**Practice / apply.** SELECT * FROM products WHERE category <> 'books'; test NULL.

#### Worked example

```sql
SELECT name FROM products WHERE price_cents<>500 ORDER BY id;
```

**Expected result / takeaway:** Pen, Mug, Lamp. NULL comparisons would be UNKNOWN rather than unequal.

**My notes:**

### Lesson 126

**NOT and LIKE**

**Explanation.** NOT negates predicates; LIKE uses % for any sequence and _ for one character. Case sensitivity depends on database/collation.

**Practice / apply.** SELECT name FROM products WHERE name NOT LIKE 'A%'; consider escaped wildcards.

#### Worked example

```sql
SELECT name FROM products WHERE name NOT LIKE 'P%' ORDER BY id;
```

**Expected result / takeaway:** Notebook, Mug, Lamp; % matches any sequence and _ matches one character.

**My notes:**

### Lesson 127

**AND**

**Explanation.** AND requires both predicates to be TRUE; parentheses make grouping explicit.

**Practice / apply.** SELECT * FROM products WHERE category='books' AND price<500;

#### Worked example

```sql
SELECT name FROM products WHERE category_id=1 AND stock>=30;
```

**Expected result / takeaway:** Pen satisfies both predicates; Notebook fails stock threshold.

**My notes:**

### Lesson 128

**BETWEEN**

**Explanation.** BETWEEN includes both boundaries. For time ranges, prefer half-open intervals to avoid end-of-day precision problems.

**Practice / apply.** SELECT * FROM products WHERE price BETWEEN 100 AND 200;

#### Worked example

```sql
SELECT name FROM products WHERE price_cents BETWEEN 150 AND 500 ORDER BY id;
```

**Expected result / takeaway:** Notebook and Pen; BETWEEN includes both endpoints.

**My notes:**

### Lesson 129

**OR**

**Explanation.** OR accepts rows where at least one predicate is TRUE. AND binds more tightly than OR.

**Practice / apply.** Compare a OR b AND c with (a OR b) AND c using fixtures.

#### Worked example

```sql
SELECT name FROM products WHERE (category_id=1 OR category_id=2) AND stock>=20 ORDER BY id;
```

**Expected result / takeaway:** Notebook and Pen; parentheses make the intended grouping explicit.

**My notes:**

### Lesson 130

**IN operator**

**Explanation.** IN tests membership in a list or subquery. NOT IN can behave unexpectedly when the set contains NULL.

**Practice / apply.** SELECT * FROM products WHERE category IN ('books','tools'); compare NOT EXISTS.

#### Worked example

```sql
SELECT name FROM products WHERE category_id IN (1,2) ORDER BY id;
```

**Expected result / takeaway:** All four fixture products. NOT IN with NULL requires careful handling.

**My notes:**

### Lesson 131

**Challenges 1**

**Explanation.** Practice combining projections, predicates and membership conditions.

**Practice / apply.** Write three filters and predict result rows before executing; include NULL and boundary values.

#### Worked example

```sql
SELECT name FROM products WHERE category_id=2 AND price_cents<2000 ORDER BY id;
```

**Expected result / takeaway:** Mug is the only matching home product; combine predicates to solve the challenge.

**My notes:**

### Lesson 132

**ORDER BY**

**Explanation.** ORDER BY controls output order; without it, row order is unspecified. Add a unique tie-breaker for stable pagination.

**Practice / apply.** SELECT * FROM products ORDER BY price DESC,id ASC;

#### Worked example

```sql
SELECT name,price_cents FROM products ORDER BY price_cents DESC,id ASC;
```

**Expected result / takeaway:** Lamp, Mug, Notebook, Pen. id provides a deterministic tie-breaker.

**My notes:**

### Lesson 133

**LIMIT**

**Explanation.** LIMIT caps rows in many dialects; use ORDER BY for deterministic results. Offset pagination may drift under writes.

**Practice / apply.** SELECT * FROM products ORDER BY id LIMIT 10; compare keyset pagination.

#### Worked example

```sql
SELECT name FROM products ORDER BY price_cents DESC,id LIMIT 2;
```

**Expected result / takeaway:** Lamp and Mug; LIMIT without ORDER BY gives no stable choice of rows.

**My notes:**

### Lesson 134

**COUNT and SUM**

**Explanation.** COUNT(*) counts rows; COUNT(column) counts non-NULL values. SUM ignores NULL and returns NULL on no non-NULL input.

**Practice / apply.** Compare COUNT(*),COUNT(price),SUM(price) on a fixture containing NULL.

#### Worked example

```sql
SELECT COUNT(*) AS products,SUM(stock) AS units FROM products;
```

**Expected result / takeaway:** products=4, units=84; COUNT(*) counts rows and SUM ignores NULL.

**My notes:**

### Lesson 135

**MAX, MIN, AVG**

**Explanation.** MAX/MIN find extrema; AVG computes mean over non-NULL values. These aggregate functions reduce rows to summaries.

**Practice / apply.** SELECT MIN(price),MAX(price),AVG(price) FROM products;

#### Worked example

```sql
SELECT MAX(price_cents),MIN(price_cents),AVG(price_cents) FROM products;
```

**Expected result / takeaway:** 3500, 150, 1337.5. Aggregates collapse many rows into one.

**My notes:**

### Lesson 136

**GROUP BY**

**Explanation.** GROUP BY partitions rows by grouping keys before aggregate calculation. Nonaggregated selected columns generally need grouping or functional dependency.

**Practice / apply.** SELECT category,COUNT(*) FROM products GROUP BY category;

#### Worked example

```sql
SELECT category_id,COUNT(*) FROM products GROUP BY category_id ORDER BY category_id;
```

**Expected result / takeaway:** Category 1 has 2 products, category 2 has 2; empty categories require an outer join.

**My notes:**

### Lesson 137

**HAVING**

**Explanation.** HAVING filters groups after aggregation; WHERE filters input rows before grouping.

**Practice / apply.** SELECT category,COUNT(*) FROM products GROUP BY category HAVING COUNT(*)>2;

#### Worked example

```sql
SELECT category_id,AVG(price_cents) AS avg_price FROM products GROUP BY category_id HAVING AVG(price_cents)>1000;
```

**Expected result / takeaway:** Category 2 has average 2350; HAVING filters grouped results.

**My notes:**

### Lesson 138

**Challenges 2**

**Explanation.** Practice grouped statistics and deterministic sorting.

**Practice / apply.** Return categories with more than two products, ordered by average price; test an empty table.

#### Worked example

```sql
SELECT category_id,SUM(stock) AS units FROM products GROUP BY category_id HAVING SUM(stock)>20;
```

**Expected result / takeaway:** Category 1 has 70 units; category 2 has 14 and is excluded.

**My notes:**

### Lesson 139

**Manipulating data**

**Explanation.** DML changes rows using INSERT, UPDATE and DELETE. Transactions group changes atomically; constraints reject invalid states.

**Practice / apply.** Run BEGIN; perform a test mutation; ROLLBACK; confirm original data.

#### Worked example

```sql
BEGIN; UPDATE products SET stock=stock-1 WHERE id=1; ROLLBACK;
```

**Expected result / takeaway:** The temporary update is rolled back. Use transactions for related writes.

#### 6. Mutation and transactional correctness

```sql
BEGIN;
INSERT INTO products(category_id,name,price_cents,stock)
VALUES (1,'Pencil',100,30) RETURNING id;
UPDATE products SET price_cents=CASE
 WHEN category_id=1 THEN price_cents-50 ELSE price_cents END
WHERE category_id=1 AND price_cents>=50;
DELETE FROM products WHERE name='Pencil' AND category_id=1;
ROLLBACK;
```

Use explicit WHERE clauses and inspect affected rows. DROP TABLE removes a schema object and its data; DELETE removes matching rows. ALTER TABLE changes the schema, which may acquire locks. Introduce changes compatibly before enforcing stricter constraints on live data.

Atomic inventory reservation must not follow an unsafe read-then-write pattern. Instead, make the check and mutation one statement within a transaction.

```sql
BEGIN;
UPDATE products SET stock=stock-2
WHERE id=1 AND stock>=2 RETURNING id,stock;
-- If no row returned, rollback and report insufficient stock.
-- Otherwise insert the order and order item in this same transaction.
ROLLBACK;
```

Concurrent updates to the same row are serialized by PostgreSQL row locking; the conditional predicate prevents stock from going negative. Multi-row operations need a consistent lock order and appropriate isolation. Transactions provide atomicity, consistency, isolation and durability. Constraints remain important even if application validation is present.

**My notes:**

### Lesson 140

**INSERT INTO**

**Explanation.** INSERT adds rows; name columns explicitly and use bound parameters in application code. Unique constraints protect against duplicates.

**Practice / apply.** INSERT INTO products(name,price) VALUES ('Notebook',10);

#### Worked example

```sql
BEGIN; INSERT INTO products(category_id,name,price_cents,stock) VALUES(1,'Pencil',100,30) RETURNING id; ROLLBACK;
```

**Expected result / takeaway:** A new row receives a generated ID; rollback removes the row but sequence gaps are normal.

**My notes:**

### Lesson 141

**UPDATE**

**Explanation.** UPDATE changes matching rows; omitting WHERE updates every row. Validate affected-row counts and consider optimistic locking.

**Practice / apply.** UPDATE products SET price=12 WHERE id=1; inspect row count.

#### Worked example

```sql
BEGIN; UPDATE products SET price_cents=600 WHERE id=1 RETURNING name,price_cents; ROLLBACK;
```

**Expected result / takeaway:** Notebook is returned with 600 before rollback. Missing WHERE would update all rows.

**My notes:**

### Lesson 142

**DELETE**

**Explanation.** DELETE removes matching rows; foreign keys may restrict or cascade deletion. Preview the predicate before mutation.

**Practice / apply.** In a transaction, SELECT ... WHERE id=1; DELETE FROM products WHERE id=1; ROLLBACK.

#### Worked example

```sql
BEGIN; DELETE FROM products WHERE id=4 RETURNING name; ROLLBACK;
```

**Expected result / takeaway:** Lamp is removed within the transaction; rollback restores it. Foreign keys may block deletes.

**My notes:**

### Lesson 143

**Section 1 Recap**

**Explanation.** Review logical query flow FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → LIMIT.

**Practice / apply.** Explain why an aggregate predicate belongs in HAVING.

#### Worked example

```sql
SELECT category_id,COUNT(*) FROM products WHERE stock>=10 GROUP BY category_id HAVING COUNT(*)>=2;
```

**Expected result / takeaway:** Category 1 only; filter rows first, then group, then filter groups.

**My notes:**

## Creating and Joining Tables

### Lesson 144

**Introduction to Multiple Tables**

**Explanation.** Normalize related entities into tables with primary and foreign keys; use joins to reconstruct combined views.

**Practice / apply.** Model customers and orders as one-to-many.

#### Worked example

```text
categories 1→many products; orders many↔many products via order_items.
```

**Expected result / takeaway:** Normalize repeated entities and use foreign keys to preserve relationships.

**My notes:**

### Lesson 145

**Setup**

**Explanation.** Prepare fixtures containing matches, missing relationships and duplicate values so join behavior is observable.

**Practice / apply.** Create customers and orders tables with a foreign key and a customer without orders.

#### Worked example

```sql
SELECT COUNT(*) FROM categories; SELECT COUNT(*) FROM products;
```

**Expected result / takeaway:** 3 categories and 4 products after executing the clean fixture setup.

**My notes:**

### Lesson 146

**Creating tables**

**Explanation.** CREATE TABLE defines columns, types, constraints and keys. Prefer explicit NOT NULL, UNIQUE and CHECK constraints for invariants.

**Practice / apply.** CREATE TABLE customers(id INTEGER PRIMARY KEY,name TEXT NOT NULL);

#### Worked example

```sql
CREATE TEMP TABLE tags(id bigint PRIMARY KEY,name text NOT NULL UNIQUE);
```

**Expected result / takeaway:** Defines a key, required value and uniqueness constraint; temp table is session-local.

**My notes:**

### Lesson 147

**Populating tables**

**Explanation.** Populate parent rows before child rows when foreign keys are enforced. Parameterize multi-row inserts in apps.

**Practice / apply.** Insert two customers and three orders; try an order referencing a nonexistent customer.

#### Worked example

```sql
INSERT INTO tags(id,name) VALUES(1,'sale'),(2,'new'); SELECT * FROM tags ORDER BY id;
```

**Expected result / takeaway:** Two rows are inserted. Duplicate id or name is rejected by constraints.

**My notes:**

### Lesson 148

**Alter table**

**Explanation.** ALTER TABLE changes schema. Migration safety depends on engine locking, table size and compatibility with running application versions.

**Practice / apply.** Add a nullable email column; plan backfill before enforcing NOT NULL.

#### Worked example

```sql
ALTER TABLE tags ADD COLUMN description text; UPDATE tags SET description='Promo' WHERE id=1;
```

**Expected result / takeaway:** Existing rows receive NULL for the new column until updated.

**My notes:**

### Lesson 149

**Joins**

**Explanation.** A join matches rows using an ON predicate; one-to-many joins multiply parent rows. Missing predicates can cause Cartesian products.

**Practice / apply.** SELECT c.name,o.id FROM customers c JOIN orders o ON c.id=o.customer_id;

#### Worked example

```sql
SELECT p.name,c.name AS category FROM products p JOIN categories c ON p.category_id=c.id ORDER BY p.id;
```

**Expected result / takeaway:** Notebook/stationery, Pen/stationery, Mug/home, Lamp/home.

#### 4. Relational joins

```sql
-- INNER: only products with matching categories
SELECT p.name,c.name AS category
FROM products p JOIN categories c ON c.id=p.category_id
ORDER BY p.id;

-- LEFT: include categories without any products
SELECT c.name,COUNT(p.id) AS products
FROM categories c LEFT JOIN products p ON p.category_id=c.id
GROUP BY c.id,c.name ORDER BY c.id;
-- stationery 2; home 2; empty 0

-- RIGHT: same preservation if sides are reversed
SELECT c.name,p.name FROM products p
RIGHT JOIN categories c ON c.id=p.category_id;

-- FULL: include unmatched rows from both sides
SELECT a.id AS left_id,b.id AS right_id
FROM (VALUES (1),(2)) AS a(id)
FULL JOIN (VALUES (2),(3)) AS b(id) ON a.id=b.id;
-- (1,NULL), (2,2), (NULL,3), unordered

-- Join multiple tables and aggregate each order
SELECT o.id,c.name,COALESCE(SUM(i.quantity::bigint*i.unit_price_cents),0) AS total_cents
FROM orders o JOIN customers c ON c.id=o.customer_id
LEFT JOIN order_items i ON i.order_id=o.id
GROUP BY o.id,c.name ORDER BY o.id;
-- order 1: Ana, 1150; order 2: Dev, 1200
```

A one-to-many join multiplies rows. COUNT(*) includes null-extended rows from outer joins; COUNT(child.id) counts actual matches. Conditions on the right table in WHERE can accidentally turn a LEFT JOIN into an inner join; place match restrictions in ON when preservation is intended. Pre-aggregate independent one-to-many relationships before combining them to avoid multiplying totals.

**My notes:**

### Lesson 150

**Left and Right Join**

**Explanation.** LEFT JOIN preserves left rows; unmatched right columns become NULL. RIGHT JOIN reverses preserved side; not all dialects support every join.

**Practice / apply.** List customers with no orders using LEFT JOIN and o.id IS NULL.

#### Worked example

```sql
SELECT c.name,p.name FROM categories c LEFT JOIN products p ON p.category_id=c.id ORDER BY c.id,p.id;
```

**Expected result / takeaway:** The empty category remains with NULL product name; RIGHT JOIN reverses preservation direction.

**My notes:**

### Lesson 151

**Full join, inner join and drop**

**Explanation.** INNER JOIN returns matching pairs; FULL OUTER JOIN preserves unmatched rows from both sides. DROP TABLE removes schema and data, unlike DELETE.

**Practice / apply.** Compare joins on disposable fixtures; use DROP only for sandbox tables.

#### Worked example

```sql
SELECT a.id AS x,b.id AS y FROM (VALUES(1),(2)) a(id) FULL JOIN (VALUES(2),(3)) b(id) ON a.id=b.id;
```

**Expected result / takeaway:** Rows (1,NULL),(2,2),(NULL,3), unordered. INNER returns only (2,2); DROP removes a table entirely.

**My notes:**

### Lesson 152

**Aggregates**

**Explanation.** Aggregates over joins require attention to cardinality; COUNT(*) includes null-extended rows.

**Practice / apply.** SELECT c.id,COUNT(o.id) FROM customers c LEFT JOIN orders o ON c.id=o.customer_id GROUP BY c.id;

#### Worked example

```sql
SELECT c.name,COUNT(p.id) FROM categories c LEFT JOIN products p ON p.category_id=c.id GROUP BY c.id,c.name ORDER BY c.id;
```

**Expected result / takeaway:** stationery=2, home=2, empty=0. COUNT(*) would incorrectly count the NULL-extended row.

**My notes:**

### Lesson 153

**Joining multiple tables**

**Explanation.** Join multiple tables through declared keys and aliases. Pre-aggregate independent one-to-many relationships to avoid double counting.

**Practice / apply.** Join orders to order_items and products; verify total quantities against fixture counts.

#### Worked example

```sql
SELECT o.id,c.name,SUM(i.quantity::bigint*i.unit_price_cents) AS total FROM orders o JOIN customers c ON c.id=o.customer_id JOIN order_items i ON i.order_id=o.id GROUP BY o.id,c.name ORDER BY o.id;
```

**Expected result / takeaway:** Ana order=1150; Dev order=1200. Aggregate after following the correct foreign keys.

**My notes:**

### Lesson 154

**Section 2 Recap**

**Explanation.** Review schema constraints and join cardinality.

**Practice / apply.** Draw an ER diagram and predict the number of rows returned by each join before execution.

#### Worked example

```sql
SELECT c.name FROM categories c LEFT JOIN products p ON p.category_id=c.id WHERE p.id IS NULL;
```

**Expected result / takeaway:** empty; placing a filter on the preserved side or matching side changes outer-join semantics.

**My notes:**

## Advanced Logic and Conditions

### Lesson 155

**Introduction to Advanced SQL Logic & Conditions**

**Explanation.** Subqueries and CASE express relational conditions and conditional results. Use execution plans to assess actual performance.

**Practice / apply.** Choose a correlated and uncorrelated subquery and explain their difference.

#### Worked example

```sql
SELECT name FROM products WHERE price_cents>(SELECT AVG(price_cents) FROM products);
```

**Expected result / takeaway:** Lamp; scalar subquery returns the overall average, then the outer query compares each row.

#### 5. Subqueries, ANY, ALL, EXISTS and CASE

```sql
SELECT name FROM products
WHERE price_cents > ANY (
  SELECT price_cents FROM products WHERE category_id=1
) ORDER BY id;
-- Notebook, Mug, Lamp: greater than at least one stationery price

SELECT name FROM products
WHERE price_cents > ALL (
  SELECT price_cents FROM products WHERE category_id=1
) ORDER BY id;
-- Mug, Lamp: greater than every stationery price

SELECT c.name FROM customers c
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id=c.id);
-- Lee

SELECT name,CASE
 WHEN price_cents>=2000 THEN 'premium'
 WHEN price_cents>=500 THEN 'standard'
 ELSE 'budget'
END AS tier FROM products ORDER BY id;

SELECT name FROM products
WHERE CASE WHEN category_id=1 THEN stock>=20 ELSE stock>=10 END
ORDER BY id;
-- Notebook, Pen, Mug
```

ANY over an empty set is FALSE; ALL over an empty set is TRUE. A NULL comparison can make the result UNKNOWN when neither a decisive TRUE (ANY) nor FALSE (ALL) occurs. CASE evaluates conditions in order and returns the first matching branch.

**My notes:**

### Lesson 156

**ANY**

**Explanation.** ANY compares a scalar against a subquery; TRUE if at least one comparison is true. Empty sets return FALSE; NULL may yield UNKNOWN.

**Practice / apply.** In PostgreSQL: SELECT * FROM products WHERE price > ANY (SELECT price FROM products WHERE category='books');

#### Worked example

```sql
SELECT name FROM products WHERE price_cents>ANY(SELECT price_cents FROM products WHERE category_id=1) ORDER BY id;
```

**Expected result / takeaway:** Notebook, Mug, Lamp; at least one comparison must be true.

**My notes:**

### Lesson 157

**ALL**

**Explanation.** ALL requires every comparison to hold; it is TRUE for an empty subquery, with NULL caveats.

**Practice / apply.** Compare price > ALL(subquery) with > MAX(subquery), especially when the subquery is empty.

#### Worked example

```sql
SELECT name FROM products WHERE price_cents>ALL(SELECT price_cents FROM products WHERE category_id=1) ORDER BY id;
```

**Expected result / takeaway:** Mug and Lamp; greater than every stationery price.

**My notes:**

### Lesson 158

**EXISTS**

**Explanation.** EXISTS checks whether a subquery produces any row; selected values do not matter. Correlation ties the inner query to outer rows.

**Practice / apply.** SELECT * FROM customers c WHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id=c.id);

#### Worked example

```sql
SELECT c.name FROM customers c WHERE NOT EXISTS(SELECT 1 FROM orders o WHERE o.customer_id=c.id);
```

**Expected result / takeaway:** Lee; EXISTS checks row presence, not selected values.

**My notes:**

### Lesson 159

**CASE in SELECT**

**Explanation.** CASE produces a value from ordered WHEN conditions; first true branch wins, ELSE defaults to NULL.

**Practice / apply.** SELECT name,CASE WHEN price>=100 THEN 'premium' ELSE 'standard' END AS tier FROM products;

#### Worked example

```sql
SELECT name,CASE WHEN price_cents>=2000 THEN 'premium' WHEN price_cents>=500 THEN 'standard' ELSE 'budget' END AS tier FROM products ORDER BY id;
```

**Expected result / takeaway:** Notebook standard, Pen budget, Mug standard, Lamp premium.

**My notes:**

### Lesson 160

**CASE in WHERE**

**Explanation.** CASE in WHERE can express conditional filtering, but simple boolean predicates are often clearer and easier to optimize.

**Practice / apply.** Compare WHERE CASE WHEN price>100 THEN 1 ELSE 0 END=1 with WHERE price>100.

#### Worked example

```sql
SELECT name FROM products WHERE CASE WHEN category_id=1 THEN stock>=20 ELSE stock>=10 END ORDER BY id;
```

**Expected result / takeaway:** Notebook, Pen, Mug. A boolean CASE is usable as a WHERE condition in PostgreSQL.

**My notes:**

### Lesson 161

**CASE in UPDATE**

**Explanation.** CASE inside UPDATE calculates per-row values from existing data. Combine with an explicit WHERE and transaction.

**Practice / apply.** UPDATE products SET price=CASE WHEN category='books' THEN price*0.9 ELSE price END WHERE category='books';

#### Worked example

```sql
BEGIN; UPDATE products SET price_cents=CASE WHEN category_id=1 THEN price_cents-50 ELSE price_cents END WHERE category_id=1; ROLLBACK;
```

**Expected result / takeaway:** Notebook 450 and Pen 100 temporarily; other categories are unchanged.

**My notes:**

### Lesson 162

**CASE challenges**

**Explanation.** Practice conditional labels and updates with overlapping conditions, NULL and threshold boundaries.

**Practice / apply.** Write a CASE with three tiers and check exactly 100 and 200.

#### Worked example

```sql
SELECT name,CASE WHEN stock=0 THEN 'out' WHEN stock<10 THEN 'low' ELSE 'available' END AS availability FROM products ORDER BY id;
```

**Expected result / takeaway:** Lamp low; other fixture products available. Conditions are evaluated in order.

**My notes:**

### Lesson 163

**Section 3 Recap**

**Explanation.** Review quantifiers, EXISTS, CASE and NULL semantics.

**Practice / apply.** Explain why NOT EXISTS is usually safer than NOT IN with nullable subquery results.

#### Worked example

```sql
SELECT 5>ANY(SELECT 1 WHERE false),5>ALL(SELECT 1 WHERE false);
```

**Expected result / takeaway:** false,true; empty-set behavior is important for quantifiers.

#### 8. Mastery exercises with answers

- List every customer and order count: LEFT JOIN orders and COUNT(o.id), grouped by customer.
- Identify categories with no products: NOT EXISTS over products or LEFT JOIN with p.id IS NULL.
- Find the total revenue of paid orders: join orders to order_items, filter status='paid', sum quantity × historical unit_price_cents. Fixture total is 1150.
- Explain why a uniqueness check in JavaScript is insufficient: concurrent requests can both pass it. A database constraint resolves the race.
- Change a populated table safely: expand, backfill, validate, switch readers, and contract in separate compatible deployments (Module 11).

References: [PostgreSQL SQL documentation](https://www.postgresql.org/docs/current/sql.html), [node-postgres](https://node-postgres.com/).

**My notes:**

### Lesson 164

**ORMs**

**Explanation.** ORMs map domain objects to relational data and provide query builders, migrations and transaction APIs. They do not eliminate SQL knowledge or N+1 queries.

**Practice / apply.** Inspect generated SQL for a relation lookup; compare eager loading and per-row queries.

#### Worked example

```js
const {rows}=await pool.query('SELECT id,name FROM products WHERE category_id=$1 ORDER BY id',[1]);
```

**Expected result / takeaway:** Notebook and Pen; an ORM or driver should preserve parameterization and transaction boundaries.

#### 7. Access from Node and ORM trade-offs

Install the pg driver in a separate ESM project. Supply DATABASE_URL using a local environment or secret manager. Do not commit it.

```js
import pg from 'pg';
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
async function findProducts(categoryId, limit = 20) {
  if (!Number.isSafeInteger(categoryId) || categoryId < 1 ||
      !Number.isSafeInteger(limit) || limit < 1 || limit > 100)
    throw Error('Invalid filter');
  const { rows } = await pool.query(
    'SELECT id,name,price_cents FROM products WHERE category_id=$1 ORDER BY id LIMIT $2',
    [categoryId, limit]
  );
  return rows;
}
try { console.log(await findProducts(1)); }
finally { await pool.end(); }
```

Bind values separately; identifiers such as column names need allowlists, not value placeholders. Use one checked-out client for all statements in a transaction and release it in finally. An ORM can provide models, migrations and typed access, but generated queries still have costs. Inspect query plans with EXPLAIN; EXPLAIN ANALYZE executes the query, so use care with writes. Indexes speed selected reads at the cost of writes, storage and maintenance.

**My notes:**

