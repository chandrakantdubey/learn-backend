import sqlite3

SCHEMA = """
CREATE TABLE users  (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE);
CREATE TABLE orders (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
                     total_cents INTEGER NOT NULL CHECK (total_cents >= 0));
"""


def create_schema(conn):
    conn.executescript(SCHEMA)


class DuplicateEmail(Exception):
    pass


class Repo:
    def __init__(self, conn):
        self._conn = conn
        conn.execute("PRAGMA foreign_keys = ON")

    def add_user(self, name, email):
        try:
            with self._conn:
                cursor = self._conn.execute("INSERT INTO users (name, email) VALUES (?, ?)", (name, email.lower()))
        except sqlite3.IntegrityError as error:
            if "UNIQUE" in str(error):
                raise DuplicateEmail(email) from error
            raise
        return cursor.lastrowid

    def find_by_email(self, email):
        row = self._conn.execute("SELECT id, name, email FROM users WHERE email = ?", (email.lower(),)).fetchone()
        return None if row is None else {"id": row[0], "name": row[1], "email": row[2]}

    def add_order(self, user_id, total_cents):
        with self._conn:
            cursor = self._conn.execute("INSERT INTO orders (user_id, total_cents) VALUES (?, ?)", (user_id, total_cents))
        return cursor.lastrowid

    def spend_by_user(self):
        rows = self._conn.execute(
            "SELECT u.name, SUM(o.total_cents) AS total FROM users u JOIN orders o ON o.user_id = u.id "
            "GROUP BY u.id ORDER BY total DESC, u.name ASC"
        ).fetchall()
        return [tuple(r) for r in rows]

    def big_spenders(self, min_total):
        rows = self._conn.execute(
            "SELECT u.name FROM users u JOIN orders o ON o.user_id = u.id "
            "GROUP BY u.id HAVING SUM(o.total_cents) >= ? ORDER BY u.name",
            (min_total,),
        ).fetchall()
        return [r[0] for r in rows]
