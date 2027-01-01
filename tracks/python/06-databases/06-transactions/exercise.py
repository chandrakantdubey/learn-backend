SCHEMA = """
CREATE TABLE accounts (id TEXT PRIMARY KEY, balance_cents INTEGER NOT NULL CHECK (balance_cents >= 0));
CREATE TABLE ledger   (id INTEGER PRIMARY KEY, src TEXT NOT NULL, dst TEXT NOT NULL, amount_cents INTEGER NOT NULL);
"""


def create_schema(conn):
    conn.executescript(SCHEMA)


class UnknownAccount(Exception):
    pass


class InsufficientFunds(Exception):
    pass


def transfer(conn, src, dst, amount_cents):
    raise NotImplementedError("TODO: transfer")
