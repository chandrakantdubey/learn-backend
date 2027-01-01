import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

import sqlite3

BY_USER = "SELECT id FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 10"
BY_STATUS = "SELECT id FROM orders WHERE status = ?"


def populated():
    conn = sqlite3.connect(":memory:")
    lesson.create_schema(conn)
    with conn:
        conn.executemany(
            "INSERT INTO orders (user_id, status, created_at) VALUES (?, ?, ?)",
            [(i % 50, "open" if i % 7 == 0 else "closed", i) for i in range(2000)],
        )
    return conn


class IndexTest(unittest.TestCase):
    def test_without_indexes_the_queries_scan(self):
        conn = populated()
        self.assertTrue(any("SCAN" in line for line in lesson.explain(conn, BY_STATUS, ("open",))))

    def test_user_query_searches_an_index_and_needs_no_sort(self):
        conn = populated()
        lesson.create_indexes(conn)
        plan = " | ".join(lesson.explain(conn, BY_USER, (3,)))
        self.assertIn("USING", plan)
        self.assertIn("INDEX", plan)
        self.assertNotIn("SCAN", plan)
        self.assertNotIn("TEMP B-TREE", plan)

    def test_status_query_searches_an_index(self):
        conn = populated()
        lesson.create_indexes(conn)
        plan = " | ".join(lesson.explain(conn, BY_STATUS, ("open",)))
        self.assertIn("SEARCH", plan)
        self.assertIn("INDEX", plan)

    def test_no_more_than_two_indexes_and_idempotent(self):
        conn = populated()
        lesson.create_indexes(conn)
        lesson.create_indexes(conn)
        count = conn.execute("SELECT COUNT(*) FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL").fetchone()[0]
        self.assertTrue(1 <= count <= 2, count)

    def test_results_are_unchanged_by_indexes(self):
        conn = populated()
        before = conn.execute(BY_USER, (3,)).fetchall()
        lesson.create_indexes(conn)
        self.assertEqual(conn.execute(BY_USER, (3,)).fetchall(), before)
        self.assertEqual(len(before), 10)


if __name__ == "__main__":
    unittest.main()
