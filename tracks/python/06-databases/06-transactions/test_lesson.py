import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

import sqlite3


def bank(**balances):
    conn = sqlite3.connect(":memory:")
    lesson.create_schema(conn)
    with conn:
        conn.executemany("INSERT INTO accounts VALUES (?, ?)", balances.items())
    return conn


def balances(conn):
    return dict(conn.execute("SELECT id, balance_cents FROM accounts"))


def ledger_count(conn):
    return conn.execute("SELECT COUNT(*) FROM ledger").fetchone()[0]


class TransferTest(unittest.TestCase):
    def test_moves_money_and_writes_the_ledger(self):
        conn = bank(a=1000, b=0)
        lesson.transfer(conn, "a", "b", 400)
        self.assertEqual(balances(conn), {"a": 600, "b": 400})
        self.assertEqual(conn.execute("SELECT src, dst, amount_cents FROM ledger").fetchall(), [("a", "b", 400)])

    def test_insufficient_funds_changes_nothing(self):
        conn = bank(a=100, b=0)
        with self.assertRaises(lesson.InsufficientFunds):
            lesson.transfer(conn, "a", "b", 101)
        self.assertEqual((balances(conn), ledger_count(conn)), ({"a": 100, "b": 0}, 0))

    def test_exact_balance_is_allowed(self):
        conn = bank(a=100, b=0)
        lesson.transfer(conn, "a", "b", 100)
        self.assertEqual(balances(conn), {"a": 0, "b": 100})

    def test_unknown_accounts_change_nothing(self):
        conn = bank(a=100)
        for src, dst in [("a", "ghost"), ("ghost", "a")]:
            with self.assertRaises(lesson.UnknownAccount):
                lesson.transfer(conn, src, dst, 10)
        self.assertEqual((balances(conn), ledger_count(conn)), ({"a": 100}, 0))

    def test_invalid_amounts_and_same_account(self):
        conn = bank(a=100, b=0)
        for amount in (0, -5, 1.5, "10", True):
            with self.assertRaises(ValueError, msg=repr(amount)):
                lesson.transfer(conn, "a", "b", amount)
        with self.assertRaises(ValueError):
            lesson.transfer(conn, "a", "a", 10)
        self.assertEqual(balances(conn), {"a": 100, "b": 0})

    def test_a_failure_after_the_debit_rolls_it_back(self):
        conn = bank(a=100, b=0)
        conn.execute("DROP TABLE ledger")  # the last statement of the transfer will now fail
        with self.assertRaises(sqlite3.OperationalError):
            lesson.transfer(conn, "a", "b", 40)
        self.assertEqual(balances(conn), {"a": 100, "b": 0})

    def test_two_transfers_cannot_spend_the_same_money(self):
        conn = bank(a=100, b=0)
        lesson.transfer(conn, "a", "b", 70)
        with self.assertRaises(lesson.InsufficientFunds):
            lesson.transfer(conn, "a", "b", 70)
        self.assertEqual(balances(conn), {"a": 30, "b": 70})


if __name__ == "__main__":
    unittest.main()
