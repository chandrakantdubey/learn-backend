SCHEMA = """
CREATE TABLE orders (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL,
                     status TEXT NOT NULL, created_at INTEGER NOT NULL);
"""


def create_schema(conn):
    conn.executescript(SCHEMA)


def explain(conn, sql, params=()):
    return [row[3] for row in conn.execute("EXPLAIN QUERY PLAN " + sql, params)]


def create_indexes(conn):
    conn.execute("CREATE INDEX IF NOT EXISTS idx_orders_user_created ON orders (user_id, created_at)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (status)")
    conn.commit()
