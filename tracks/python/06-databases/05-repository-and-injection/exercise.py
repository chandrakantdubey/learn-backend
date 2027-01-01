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
        raise NotImplementedError("TODO: __init__")

    def add_user(self, name, email):
        raise NotImplementedError("TODO: add_user")

    def find_by_email(self, email):
        raise NotImplementedError("TODO: find_by_email")

    def add_order(self, user_id, total_cents):
        raise NotImplementedError("TODO: add_order")

    def spend_by_user(self):
        raise NotImplementedError("TODO: spend_by_user")

    def big_spenders(self, min_total):
        raise NotImplementedError("TODO: big_spenders")
