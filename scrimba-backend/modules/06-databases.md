# 06 — Databases

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md)

51 entries. Independent companion notes based on lesson titles and standard engineering knowledge, not video transcripts. Examples are illustrative; record course-specific differences in your own notes.

### Lesson 114

**Intro** · 0:55

**Concept and mental model.** Databases provide persistent queryable state; choose data models and constraints based on access patterns and invariants.

**Practice / active recall.** Design a simple product catalog and explain why an in-memory array cannot provide durable storage.

**My notes:** <!-- Add your own observations here. -->

## Introduction to Databases

### Lesson 115

**Introduction to Databases** · 3:08

**Concept and mental model.** A database organizes records and exposes a query or access interface; transactions and constraints support consistency.

**Practice / active recall.** List the invariants a user/order system must preserve after a crash.

**My notes:** <!-- Add your own observations here. -->

### Lesson 116

**SQL vs NoSQL** · 9:00 · SAMPLE

**Concept and mental model.** Relational databases organize tables with relationships and SQL; NoSQL describes several models with different access and consistency trade-offs.

**Practice / active recall.** Compare PostgreSQL joins with a document containing embedded order items; consider update frequency.

**My notes:** <!-- Add your own observations here. -->

### Lesson 117

**Developing with Databases** · 3:52

**Concept and mental model.** Application code uses a driver, connection pool and parameterized queries. Migrations evolve schema reproducibly.

**Practice / active recall.** Draw app → pool → database; explain why one connection per HTTP request can exhaust limits.

**My notes:** <!-- Add your own observations here. -->

### Lesson 118

**Managed vs Self-hosted** · 4:22

**Concept and mental model.** Managed databases outsource many operational tasks; self-hosting offers control but requires backups, patching, monitoring and recovery.

**Practice / active recall.** Compare cost and responsibility for a small production PostgreSQL deployment.

**My notes:** <!-- Add your own observations here. -->

## Fundamentals of SQL

### Lesson 119

**Introduction to SQL** · 4:46

**Concept and mental model.** SQL is a declarative language: specify the result rather than a procedural scan. The optimizer chooses an execution plan.

**Practice / active recall.** Read SELECT name FROM products WHERE price > 10; identify projection and predicate.

**My notes:** <!-- Add your own observations here. -->

### Lesson 120

**Project setup** · 2:25

**Concept and mental model.** Use a disposable database and reproducible fixtures. SQL dialects and type behavior vary.

**Practice / active recall.** Create a products table with id, name, price and category; insert a few rows.

**My notes:** <!-- Add your own observations here. -->

### Lesson 121

**SELECT all** · 1:15

**Concept and mental model.** SELECT * retrieves all columns; explicit projection is safer for contracts and can reduce transfer.

**Practice / active recall.** SELECT * FROM products; compare output with SELECT id,name FROM products.

**My notes:** <!-- Add your own observations here. -->

### Lesson 122

**Selecting columns** · 2:33

**Concept and mental model.** Projection selects columns and can alias expressions. Explicit names prevent accidental sensitive-field disclosure.

**Practice / active recall.** SELECT name AS product_name, price FROM products;

**My notes:** <!-- Add your own observations here. -->

### Lesson 123

**WHERE clause** · 2:58 · SAMPLE

**Concept and mental model.** WHERE filters individual rows using predicates. NULL produces UNKNOWN in most comparisons and does not pass WHERE.

**Practice / active recall.** SELECT * FROM products WHERE category = 'books'; compare IS NULL.

**My notes:** <!-- Add your own observations here. -->

### Lesson 124

**Numerical filtering** · 2:16

**Concept and mental model.** Numeric predicates support >, >=, <, <= and =. Store money using fixed-point numeric types or integer minor units.

**Practice / active recall.** SELECT * FROM products WHERE price >= 100 AND price < 200;

**My notes:** <!-- Add your own observations here. -->

### Lesson 125

**Not equal** · 2:23

**Concept and mental model.** <> is standard SQL not-equal; != works in many engines. NULL is not equal or unequal to a value without explicit IS NULL logic.

**Practice / active recall.** SELECT * FROM products WHERE category <> 'books'; test NULL.

**My notes:** <!-- Add your own observations here. -->

### Lesson 126

**NOT and LIKE** · 3:33

**Concept and mental model.** NOT negates predicates; LIKE uses % for any sequence and _ for one character. Case sensitivity depends on database/collation.

**Practice / active recall.** SELECT name FROM products WHERE name NOT LIKE 'A%'; consider escaped wildcards.

**My notes:** <!-- Add your own observations here. -->

### Lesson 127

**AND** · 2:55

**Concept and mental model.** AND requires both predicates to be TRUE; parentheses make grouping explicit.

**Practice / active recall.** SELECT * FROM products WHERE category='books' AND price<500;

**My notes:** <!-- Add your own observations here. -->

### Lesson 128

**BETWEEN** · 3:23

**Concept and mental model.** BETWEEN includes both boundaries. For time ranges, prefer half-open intervals to avoid end-of-day precision problems.

**Practice / active recall.** SELECT * FROM products WHERE price BETWEEN 100 AND 200;

**My notes:** <!-- Add your own observations here. -->

### Lesson 129

**OR** · 6:34

**Concept and mental model.** OR accepts rows where at least one predicate is TRUE. AND binds more tightly than OR.

**Practice / active recall.** Compare a OR b AND c with (a OR b) AND c using fixtures.

**My notes:** <!-- Add your own observations here. -->

### Lesson 130

**IN operator** · 4:19

**Concept and mental model.** IN tests membership in a list or subquery. NOT IN can behave unexpectedly when the set contains NULL.

**Practice / active recall.** SELECT * FROM products WHERE category IN ('books','tools'); compare NOT EXISTS.

**My notes:** <!-- Add your own observations here. -->

### Lesson 131

**Challenges 1** · 4:26

**Concept and mental model.** Practice combining projections, predicates and membership conditions.

**Practice / active recall.** Write three filters and predict result rows before executing; include NULL and boundary values.

**My notes:** <!-- Add your own observations here. -->

### Lesson 132

**ORDER BY** · 4:02

**Concept and mental model.** ORDER BY controls output order; without it, row order is unspecified. Add a unique tie-breaker for stable pagination.

**Practice / active recall.** SELECT * FROM products ORDER BY price DESC,id ASC;

**My notes:** <!-- Add your own observations here. -->

### Lesson 133

**LIMIT** · 1:54

**Concept and mental model.** LIMIT caps rows in many dialects; use ORDER BY for deterministic results. Offset pagination may drift under writes.

**Practice / active recall.** SELECT * FROM products ORDER BY id LIMIT 10; compare keyset pagination.

**My notes:** <!-- Add your own observations here. -->

### Lesson 134

**COUNT and SUM** · 2:36

**Concept and mental model.** COUNT(*) counts rows; COUNT(column) counts non-NULL values. SUM ignores NULL and returns NULL on no non-NULL input.

**Practice / active recall.** Compare COUNT(*),COUNT(price),SUM(price) on a fixture containing NULL.

**My notes:** <!-- Add your own observations here. -->

### Lesson 135

**MAX, MIN, AVG** · 4:28

**Concept and mental model.** MAX/MIN find extrema; AVG computes mean over non-NULL values. These aggregate functions reduce rows to summaries.

**Practice / active recall.** SELECT MIN(price),MAX(price),AVG(price) FROM products;

**My notes:** <!-- Add your own observations here. -->

### Lesson 136

**GROUP BY** · 2:56

**Concept and mental model.** GROUP BY partitions rows by grouping keys before aggregate calculation. Nonaggregated selected columns generally need grouping or functional dependency.

**Practice / active recall.** SELECT category,COUNT(*) FROM products GROUP BY category;

**My notes:** <!-- Add your own observations here. -->

### Lesson 137

**HAVING** · 2:44

**Concept and mental model.** HAVING filters groups after aggregation; WHERE filters input rows before grouping.

**Practice / active recall.** SELECT category,COUNT(*) FROM products GROUP BY category HAVING COUNT(*)>2;

**My notes:** <!-- Add your own observations here. -->

### Lesson 138

**Challenges 2** · 2:10

**Concept and mental model.** Practice grouped statistics and deterministic sorting.

**Practice / active recall.** Return categories with more than two products, ordered by average price; test an empty table.

**My notes:** <!-- Add your own observations here. -->

### Lesson 139

**Manipulating data** · 1:58

**Concept and mental model.** DML changes rows using INSERT, UPDATE and DELETE. Transactions group changes atomically; constraints reject invalid states.

**Practice / active recall.** Run BEGIN; perform a test mutation; ROLLBACK; confirm original data.

**My notes:** <!-- Add your own observations here. -->

### Lesson 140

**INSERT INTO** · 3:22

**Concept and mental model.** INSERT adds rows; name columns explicitly and use bound parameters in application code. Unique constraints protect against duplicates.

**Practice / active recall.** INSERT INTO products(name,price) VALUES ('Notebook',10);

**My notes:** <!-- Add your own observations here. -->

### Lesson 141

**UPDATE** · 4:36

**Concept and mental model.** UPDATE changes matching rows; omitting WHERE updates every row. Validate affected-row counts and consider optimistic locking.

**Practice / active recall.** UPDATE products SET price=12 WHERE id=1; inspect row count.

**My notes:** <!-- Add your own observations here. -->

### Lesson 142

**DELETE** · 2:13

**Concept and mental model.** DELETE removes matching rows; foreign keys may restrict or cascade deletion. Preview the predicate before mutation.

**Practice / active recall.** In a transaction, SELECT ... WHERE id=1; DELETE FROM products WHERE id=1; ROLLBACK.

**My notes:** <!-- Add your own observations here. -->

### Lesson 143

**Section 1 Recap** · 1:36

**Concept and mental model.** Review logical query flow FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → LIMIT.

**Practice / active recall.** Explain why an aggregate predicate belongs in HAVING.

**My notes:** <!-- Add your own observations here. -->

## Creating and Joining Tables

### Lesson 144

**Introduction to Multiple Tables** · 1:28

**Concept and mental model.** Normalize related entities into tables with primary and foreign keys; use joins to reconstruct combined views.

**Practice / active recall.** Model customers and orders as one-to-many.

**My notes:** <!-- Add your own observations here. -->

### Lesson 145

**Setup** · 1:39

**Concept and mental model.** Prepare fixtures containing matches, missing relationships and duplicate values so join behavior is observable.

**Practice / active recall.** Create customers and orders tables with a foreign key and a customer without orders.

**My notes:** <!-- Add your own observations here. -->

### Lesson 146

**Creating tables** · 10:37

**Concept and mental model.** CREATE TABLE defines columns, types, constraints and keys. Prefer explicit NOT NULL, UNIQUE and CHECK constraints for invariants.

**Practice / active recall.** CREATE TABLE customers(id INTEGER PRIMARY KEY,name TEXT NOT NULL);

**My notes:** <!-- Add your own observations here. -->

### Lesson 147

**Populating tables** · 4:32

**Concept and mental model.** Populate parent rows before child rows when foreign keys are enforced. Parameterize multi-row inserts in apps.

**Practice / active recall.** Insert two customers and three orders; try an order referencing a nonexistent customer.

**My notes:** <!-- Add your own observations here. -->

### Lesson 148

**Alter table** · 9:48

**Concept and mental model.** ALTER TABLE changes schema. Migration safety depends on engine locking, table size and compatibility with running application versions.

**Practice / active recall.** Add a nullable email column; plan backfill before enforcing NOT NULL.

**My notes:** <!-- Add your own observations here. -->

### Lesson 149

**Joins** · 2:11

**Concept and mental model.** A join matches rows using an ON predicate; one-to-many joins multiply parent rows. Missing predicates can cause Cartesian products.

**Practice / active recall.** SELECT c.name,o.id FROM customers c JOIN orders o ON c.id=o.customer_id;

**My notes:** <!-- Add your own observations here. -->

### Lesson 150

**Left and Right Join** · 8:50

**Concept and mental model.** LEFT JOIN preserves left rows; unmatched right columns become NULL. RIGHT JOIN reverses preserved side; not all dialects support every join.

**Practice / active recall.** List customers with no orders using LEFT JOIN and o.id IS NULL.

**My notes:** <!-- Add your own observations here. -->

### Lesson 151

**Full join, inner join and drop** · 11:18

**Concept and mental model.** INNER JOIN returns matching pairs; FULL OUTER JOIN preserves unmatched rows from both sides. DROP TABLE removes schema and data, unlike DELETE.

**Practice / active recall.** Compare joins on disposable fixtures; use DROP only for sandbox tables.

**My notes:** <!-- Add your own observations here. -->

### Lesson 152

**Aggregates** · 7:04

**Concept and mental model.** Aggregates over joins require attention to cardinality; COUNT(*) includes null-extended rows.

**Practice / active recall.** SELECT c.id,COUNT(o.id) FROM customers c LEFT JOIN orders o ON c.id=o.customer_id GROUP BY c.id;

**My notes:** <!-- Add your own observations here. -->

### Lesson 153

**Joining multiple tables** · 7:59

**Concept and mental model.** Join multiple tables through declared keys and aliases. Pre-aggregate independent one-to-many relationships to avoid double counting.

**Practice / active recall.** Join orders to order_items and products; verify total quantities against fixture counts.

**My notes:** <!-- Add your own observations here. -->

### Lesson 154

**Section 2 Recap** · 0:36

**Concept and mental model.** Review schema constraints and join cardinality.

**Practice / active recall.** Draw an ER diagram and predict the number of rows returned by each join before execution.

**My notes:** <!-- Add your own observations here. -->

## Advanced Logic and Conditions

### Lesson 155

**Introduction to Advanced SQL Logic & Conditions** · 0:46

**Concept and mental model.** Subqueries and CASE express relational conditions and conditional results. Use execution plans to assess actual performance.

**Practice / active recall.** Choose a correlated and uncorrelated subquery and explain their difference.

**My notes:** <!-- Add your own observations here. -->

### Lesson 156

**ANY** · 8:51

**Concept and mental model.** ANY compares a scalar against a subquery; TRUE if at least one comparison is true. Empty sets return FALSE; NULL may yield UNKNOWN.

**Practice / active recall.** In PostgreSQL: SELECT * FROM products WHERE price > ANY (SELECT price FROM products WHERE category='books');

**My notes:** <!-- Add your own observations here. -->

### Lesson 157

**ALL** · 3:03

**Concept and mental model.** ALL requires every comparison to hold; it is TRUE for an empty subquery, with NULL caveats.

**Practice / active recall.** Compare price > ALL(subquery) with > MAX(subquery), especially when the subquery is empty.

**My notes:** <!-- Add your own observations here. -->

### Lesson 158

**EXISTS** · 8:02

**Concept and mental model.** EXISTS checks whether a subquery produces any row; selected values do not matter. Correlation ties the inner query to outer rows.

**Practice / active recall.** SELECT * FROM customers c WHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id=c.id);

**My notes:** <!-- Add your own observations here. -->

### Lesson 159

**CASE in SELECT** · 6:43

**Concept and mental model.** CASE produces a value from ordered WHEN conditions; first true branch wins, ELSE defaults to NULL.

**Practice / active recall.** SELECT name,CASE WHEN price>=100 THEN 'premium' ELSE 'standard' END AS tier FROM products;

**My notes:** <!-- Add your own observations here. -->

### Lesson 160

**CASE in WHERE** · 5:17

**Concept and mental model.** CASE in WHERE can express conditional filtering, but simple boolean predicates are often clearer and easier to optimize.

**Practice / active recall.** Compare WHERE CASE WHEN price>100 THEN 1 ELSE 0 END=1 with WHERE price>100.

**My notes:** <!-- Add your own observations here. -->

### Lesson 161

**CASE in UPDATE** · 6:11

**Concept and mental model.** CASE inside UPDATE calculates per-row values from existing data. Combine with an explicit WHERE and transaction.

**Practice / active recall.** UPDATE products SET price=CASE WHEN category='books' THEN price*0.9 ELSE price END WHERE category='books';

**My notes:** <!-- Add your own observations here. -->

### Lesson 162

**CASE challenges** · 5:18

**Concept and mental model.** Practice conditional labels and updates with overlapping conditions, NULL and threshold boundaries.

**Practice / active recall.** Write a CASE with three tiers and check exactly 100 and 200.

**My notes:** <!-- Add your own observations here. -->

### Lesson 163

**Section 3 Recap** · 0:46

**Concept and mental model.** Review quantifiers, EXISTS, CASE and NULL semantics.

**Practice / active recall.** Explain why NOT EXISTS is usually safer than NOT IN with nullable subquery results.

**My notes:** <!-- Add your own observations here. -->

### Lesson 164

**ORMs** · 8:55

**Concept and mental model.** ORMs map domain objects to relational data and provide query builders, migrations and transaction APIs. They do not eliminate SQL knowledge or N+1 queries.

**Practice / active recall.** Inspect generated SQL for a relation lookup; compare eager loading and per-row queries.

**My notes:** <!-- Add your own observations here. -->

