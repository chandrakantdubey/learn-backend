import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

import sqlite3


def make_repo():
    conn = sqlite3.connect(":memory:")
    lesson.create_schema(conn)
    return conn, lesson.Repo(conn)


class RepoTest(unittest.TestCase):
    def test_add_and_find_user_case_insensitively(self):
        _, repo = make_repo()
        uid = repo.add_user("Ann", "Ann@Example.com")
        self.assertEqual(repo.find_by_email("ANN@example.COM"), {"id": uid, "name": "Ann", "email": "ann@example.com"})
        self.assertIsNone(repo.find_by_email("nobody@example.com"))

    def test_duplicate_email(self):
        _, repo = make_repo()
        repo.add_user("Ann", "ann@example.com")
        with self.assertRaises(lesson.DuplicateEmail):
            repo.add_user("Other", "ANN@example.com")

    def test_sql_injection_is_inert(self):
        _, repo = make_repo()
        repo.add_user("Ann", "ann@example.com")
        self.assertIsNone(repo.find_by_email("x' OR '1'='1"))
        self.assertIsNone(repo.find_by_email("' OR 1=1 --"))
        repo.add_user("Bob", "o'brien@example.com")
        self.assertEqual(repo.find_by_email("o'brien@example.com")["name"], "Bob")

    def test_constraints_are_enforced_by_the_database(self):
        _, repo = make_repo()
        uid = repo.add_user("Ann", "ann@example.com")
        with self.assertRaises(sqlite3.IntegrityError):
            repo.add_order(999, 100)
        with self.assertRaises(sqlite3.IntegrityError):
            repo.add_order(uid, -1)
        self.assertGreater(repo.add_order(uid, 0), 0)

    def test_spend_by_user_joins_groups_and_sorts(self):
        _, repo = make_repo()
        ann, bob, cy = (repo.add_user(n, f"{n}@x.com") for n in ("Ann", "Bob", "Cy"))
        repo.add_user("Idle", "idle@x.com")
        for user, total in [(ann, 300), (ann, 200), (bob, 500), (cy, 100)]:
            repo.add_order(user, total)
        self.assertEqual(repo.spend_by_user(), [("Ann", 500), ("Bob", 500), ("Cy", 100)])

    def test_big_spenders_uses_having(self):
        _, repo = make_repo()
        ann, bob = repo.add_user("Ann", "a@x.com"), repo.add_user("Bob", "b@x.com")
        for user, total in [(ann, 300), (ann, 200), (bob, 499)]:
            repo.add_order(user, total)
        self.assertEqual(repo.big_spenders(500), ["Ann"])
        self.assertEqual(repo.big_spenders(499), ["Ann", "Bob"])
        self.assertEqual(repo.big_spenders(10_000), [])


if __name__ == "__main__":
    unittest.main()
