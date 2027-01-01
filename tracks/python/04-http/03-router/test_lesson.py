import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)


def make():
    r = lesson.Router()
    r.add("GET", "/users", "list")
    r.add("POST", "/users", "create")
    r.add("GET", "/users/me", "me")
    r.add("GET", "/users/:id", "show")
    r.add("GET", "/users/:id/posts/:post_id", "post")
    return r


class RouterTest(unittest.TestCase):
    def test_match_and_params(self):
        res = make().resolve("GET", "/users/42/posts/7")
        self.assertEqual(res, {"status": 200, "handler": "post", "params": {"id": "42", "post_id": "7"}})

    def test_literal_beats_param(self):
        self.assertEqual(make().resolve("GET", "/users/me")["handler"], "me")
        self.assertEqual(make().resolve("GET", "/users/9")["handler"], "show")

    def test_404_and_405(self):
        r = make()
        self.assertEqual(r.resolve("GET", "/nope"), {"status": 404})
        self.assertEqual(r.resolve("DELETE", "/users"), {"status": 405, "allow": ["GET", "POST"]})
        self.assertEqual(r.resolve("POST", "/users/5"), {"status": 405, "allow": ["GET"]})

    def test_normalization(self):
        r = make()
        self.assertEqual(r.resolve("get", "/users/")["handler"], "list")
        self.assertEqual(r.resolve("GET", "/users?page=2")["handler"], "list")

    def test_percent_decoding(self):
        self.assertEqual(make().resolve("GET", "/users/a%20b")["params"], {"id": "a b"})

    def test_param_needs_a_segment(self):
        self.assertEqual(make().resolve("GET", "/users//posts/1"), {"status": 404})


if __name__ == "__main__":
    unittest.main()
