"""Shared fixture for the database lessons: a small shop in an in-memory SQLite database."""
import sqlite3

SCHEMA = """
CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT NOT NULL, city TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE products  (id INTEGER PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, price_cents INTEGER NOT NULL CHECK (price_cents >= 0), stock INTEGER NOT NULL CHECK (stock >= 0));
CREATE TABLE orders    (id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers(id), status TEXT NOT NULL CHECK (status IN ('paid','shipped','cancelled')), created_at TEXT NOT NULL);
CREATE TABLE order_items (order_id INTEGER NOT NULL REFERENCES orders(id), product_id INTEGER NOT NULL REFERENCES products(id), qty INTEGER NOT NULL CHECK (qty > 0), unit_price_cents INTEGER NOT NULL, PRIMARY KEY (order_id, product_id));
"""

DATA = """
INSERT INTO customers VALUES (1,'Ana','Berlin','2024-01-05'),(2,'Bo','Paris','2024-02-10'),(3,'Cy','Berlin','2024-03-15'),(4,'Di','Madrid','2024-04-20'),(5,'Eli','Paris','2024-05-25');
INSERT INTO products VALUES (1,'Pen','stationery',150,100),(2,'Notebook','stationery',450,50),(3,'Lamp','home',2500,10),(4,'Mug','home',800,0),(5,'Backpack','bags',4500,5),(6,'Pouch','bags',900,30),(7,'Poster','home',1200,8);
INSERT INTO orders VALUES (1,1,'paid','2024-06-01'),(2,1,'shipped','2024-06-05'),(3,2,'paid','2024-06-02'),(4,3,'cancelled','2024-06-03'),(5,3,'paid','2024-06-10'),(6,4,'paid','2024-06-11');
INSERT INTO order_items VALUES (1,1,10,150),(1,2,2,450),(2,3,1,2500),(3,2,1,450),(3,6,3,900),(4,5,1,4500),(5,1,4,150),(5,4,2,800),(6,5,2,4500),(6,3,1,2500);
"""


def seeded_db():
    conn = sqlite3.connect(":memory:")
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.executescript(SCHEMA)
    conn.executescript(DATA)
    return conn
