import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

class ParseTest(unittest.TestCase):
    def test_basic(self):
        self.assertEqual(lesson.parse_cookie_header("a=1; b=2;c=3"), {"a": "1", "b": "2", "c": "3"})

    def test_first_equals_splits_and_first_duplicate_wins(self):
        self.assertEqual(lesson.parse_cookie_header("token=a=b=c; token=other"), {"token": "a=b=c"})

    def test_malformed_pairs_are_skipped(self):
        self.assertEqual(lesson.parse_cookie_header("novalue; =x; ok=1; ;"), {"ok": "1"})
        self.assertEqual(lesson.parse_cookie_header(""), {})

    def test_quotes_and_percent_decoding(self):
        self.assertEqual(lesson.parse_cookie_header('a="x y"; b=%7Bhi%7D; c=1+1'), {"a": "x y", "b": "{hi}", "c": "1+1"})


class SerializeTest(unittest.TestCase):
    def test_all_attributes_in_order(self):
        s = lesson.serialize_set_cookie("sid", "abc", max_age=60, path="/", domain="example.com", secure=True, http_only=True, same_site="Lax")
        self.assertEqual(s, "sid=abc; Max-Age=60; Path=/; Domain=example.com; Secure; HttpOnly; SameSite=Lax")

    def test_minimal(self):
        self.assertEqual(lesson.serialize_set_cookie("a", "1"), "a=1")
        self.assertEqual(lesson.serialize_set_cookie("a", "1", max_age=0), "a=1; Max-Age=0")

    def test_value_is_percent_encoded_and_round_trips(self):
        s = lesson.serialize_set_cookie("data", 'a b;c="é"')
        self.assertEqual(s, "data=a%20b%3Bc%3D%22%C3%A9%22")
        self.assertEqual(lesson.parse_cookie_header(s)["data"], 'a b;c="é"')

    def test_invalid_names(self):
        for bad in ["", "a b", "a;b", "a=b", "é", "a\n"]:
            with self.assertRaises(ValueError, msg=repr(bad)):
                lesson.serialize_set_cookie(bad, "1")

    def test_samesite_rules(self):
        with self.assertRaises(ValueError):
            lesson.serialize_set_cookie("a", "1", same_site="lax")
        with self.assertRaises(ValueError):
            lesson.serialize_set_cookie("a", "1", same_site="None")
        self.assertEqual(lesson.serialize_set_cookie("a", "1", secure=True, same_site="None"), "a=1; Secure; SameSite=None")

    def test_attribute_injection_is_rejected(self):
        for kw in ({"path": "/; Secure"}, {"domain": "x.com\r\nSet-Cookie: evil=1"}, {"max_age": "60"}, {"max_age": True}):
            with self.assertRaises(ValueError, msg=str(kw)):
                lesson.serialize_set_cookie("a", "1", **kw)


if __name__ == "__main__":
    unittest.main()
