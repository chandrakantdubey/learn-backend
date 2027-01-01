SCHEMA = """
CREATE TABLE orders (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL,
                     status TEXT NOT NULL, created_at INTEGER NOT NULL);
"""


def create_schema(conn):
    conn.executescript(SCHEMA)


def explain(conn, sql, params=()):
    return [row[3] for row in conn.execute("EXPLAIN QUERY PLAN " + sql, params)]


def create_indexes(conn):
    raise NotImplementedError("TODO: create_indexes")
