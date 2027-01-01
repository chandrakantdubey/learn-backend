import os
import re
import sqlite3
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)


def fresh():
    conn = sqlite3.connect(":memory:")
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.executescript(lesson.SCHEMA)
    return conn


class SchemaTest(unittest.TestCase):
    def rejects(self, conn, sql, pattern, params=()):
        with self.assertRaises(sqlite3.IntegrityError, msg=sql) as ctx:
            conn.execute(sql, params)
        self.assertRegex(str(ctx.exception), re.compile(pattern, re.I), sql)

    def test_schema_creates_the_tables(self):
        conn = fresh()
        names = {r["name"] for r in conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
        self.assertTrue({"users", "posts", "tags", "post_tags"} <= names, names)

    def test_valid_rows_and_defaults(self):
        conn = fresh()
        conn.execute("INSERT INTO users (email, name) VALUES ('ann@example.com', 'Ann')")
        u = conn.execute("SELECT * FROM users").fetchone()
        self.assertEqual(u["role"], "member")
        self.assertRegex(u["created_at"], r"^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$")
        conn.execute("INSERT INTO posts (user_id, title) VALUES (1, 'Hello')")
        p = conn.execute("SELECT * FROM posts").fetchone()
        self.assertEqual((p["status"], p["body"], p["published_at"]), ("draft", "", None))

    def test_email_required_unique_and_case_insensitive(self):
        conn = fresh()
        conn.execute("INSERT INTO users (email, name) VALUES ('Ann@Example.com', 'Ann')")
        self.rejects(conn, "INSERT INTO users (email, name) VALUES ('ann@example.com', 'Other')", "UNIQUE")
        self.rejects(conn, "INSERT INTO users (name) VALUES ('NoEmail')", "NOT NULL")

    def test_blank_names_and_unknown_roles(self):
        conn = fresh()
        self.rejects(conn, "INSERT INTO users (email, name) VALUES ('a@x.co', '   ')", "CHECK")
        self.rejects(conn, "INSERT INTO users (email, name, role) VALUES ('a@x.co', 'A', 'root')", "CHECK")
        conn.execute("INSERT INTO users (email, name, role) VALUES ('b@x.co', 'B', 'admin')")

    def test_posts_rules(self):
        conn = fresh()
        conn.execute("INSERT INTO users (email, name) VALUES ('a@x.co', 'A')")
        self.rejects(conn, "INSERT INTO posts (user_id, title) VALUES (99, 'x')", "FOREIGN KEY")
        self.rejects(conn, "INSERT INTO posts (user_id, title) VALUES (1, '')", "CHECK")
        self.rejects(conn, "INSERT INTO posts (user_id, title) VALUES (1, ?)", "CHECK", ("x" * 201,))
        self.rejects(conn, "INSERT INTO posts (user_id, title) VALUES (NULL, 'x')", "NOT NULL")
        self.rejects(conn, "INSERT INTO posts (user_id, title, status) VALUES (1, 'x', 'archived')", "CHECK")
        self.rejects(conn, "INSERT INTO posts (user_id, title, status) VALUES (1, 'x', 'published')", "CHECK")
        conn.execute("INSERT INTO posts (user_id, title, status, published_at) VALUES (1, 'x', 'published', '2024-01-01')")
        conn.execute("INSERT INTO posts (user_id, title) VALUES (1, ?)", ("y" * 200,))

    def test_publish_rule_holds_on_update(self):
        conn = fresh()
        conn.execute("INSERT INTO users (email, name) VALUES ('a@x.co', 'A')")
        conn.execute("INSERT INTO posts (user_id, title) VALUES (1, 'x')")
        self.rejects(conn, "UPDATE posts SET status = 'published' WHERE id = 1", "CHECK")

    def test_deleting_a_user_cascades(self):
        conn = fresh()
        conn.execute("INSERT INTO users (email, name) VALUES ('a@x.co', 'A')")
        conn.execute("INSERT INTO posts (user_id, title) VALUES (1, 'x')")
        conn.execute("INSERT INTO tags (name) VALUES ('py')")
        conn.execute("INSERT INTO post_tags VALUES (1, 1)")
        conn.execute("DELETE FROM users WHERE id = 1")
        count = lambda t: conn.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
        self.assertEqual((count("posts"), count("post_tags"), count("tags")), (0, 0, 1))

    def test_tags_and_links(self):
        conn = fresh()
        conn.execute("INSERT INTO users (email, name) VALUES ('a@x.co', 'A')")
        conn.execute("INSERT INTO posts (user_id, title) VALUES (1, 'x')")
        conn.execute("INSERT INTO tags (name) VALUES ('py')")
        self.rejects(conn, "INSERT INTO tags (name) VALUES ('py')", "UNIQUE")
        self.rejects(conn, "INSERT INTO tags (name) VALUES (NULL)", "NOT NULL")
        conn.execute("INSERT INTO post_tags VALUES (1, 1)")
        self.rejects(conn, "INSERT INTO post_tags VALUES (1, 1)", "UNIQUE|PRIMARY KEY")
        self.rejects(conn, "INSERT INTO post_tags VALUES (1, 9)", "FOREIGN KEY")
        self.rejects(conn, "INSERT INTO post_tags VALUES (9, 1)", "FOREIGN KEY")


if __name__ == "__main__":
    unittest.main()
