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
    if isinstance(amount_cents, bool) or not isinstance(amount_cents, int) or amount_cents <= 0:
        raise ValueError("amount must be a positive integer")
    if src == dst:
        raise ValueError("source and destination must differ")
    with conn:  # commit on success, roll back on any exception
        known = {row[0] for row in conn.execute("SELECT id FROM accounts WHERE id IN (?, ?)", (src, dst))}
        if known != {src, dst}:
            raise UnknownAccount(sorted({src, dst} - known))
        debited = conn.execute(
            "UPDATE accounts SET balance_cents = balance_cents - ? WHERE id = ? AND balance_cents >= ?",
            (amount_cents, src, amount_cents),
        )
        if debited.rowcount == 0:
            raise InsufficientFunds(src)
        conn.execute("UPDATE accounts SET balance_cents = balance_cents + ? WHERE id = ?", (amount_cents, dst))
        conn.execute("INSERT INTO ledger (src, dst, amount_cents) VALUES (?, ?, ?)", (src, dst, amount_cents))
