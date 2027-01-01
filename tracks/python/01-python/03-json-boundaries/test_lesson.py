import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

class ParseTest(unittest.TestCase):
    def test_valid_json(self):
        self.assertEqual(lesson.safe_json_parse('{"a": [1, 2.5, null, true]}'), {"ok": True, "value": {"a": [1, 2.5, None, True]}})
        self.assertEqual(lesson.safe_json_parse(b'"h\xc3\xa9"'), {"ok": True, "value": "hé"})
        self.assertEqual(lesson.safe_json_parse("0"), {"ok": True, "value": 0})

    def test_invalid_json_never_raises(self):
        for text in ("{nope", "", "[1,]", "{'a': 1}"):
            r = lesson.safe_json_parse(text)
            self.assertFalse(r["ok"], text)
            self.assertIsInstance(r["error"], str)
        self.assertEqual(lesson.safe_json_parse(None), {"ok": False, "error": "expected text"})
        self.assertEqual(lesson.safe_json_parse(42), {"ok": False, "error": "expected text"})

    def test_non_standard_numbers_are_rejected(self):
        for text in ("NaN", "[Infinity]", '{"x": -Infinity}'):
            self.assertEqual(lesson.safe_json_parse(text), {"ok": False, "error": "invalid number"}, text)

    def test_duplicate_keys_are_rejected_at_any_depth(self):
        self.assertEqual(lesson.safe_json_parse('{"role": "user", "role": "admin"}'), {"ok": False, "error": "duplicate key: role"})
        self.assertEqual(lesson.safe_json_parse('{"a": {"b": 1, "b": 2}}'), {"ok": False, "error": "duplicate key: b"})
        self.assertTrue(lesson.safe_json_parse('[{"a": 1}, {"a": 2}]')["ok"])

    def test_parse_json_object(self):
        self.assertEqual(lesson.parse_json_object('{"a": 1}'), {"ok": True, "value": {"a": 1}})
        for text in ("[1]", "null", '"x"', "3"):
            self.assertEqual(lesson.parse_json_object(text), {"ok": False, "error": "expected a JSON object"}, text)
        self.assertFalse(lesson.parse_json_object("{bad")["ok"])


class CanonicalTest(unittest.TestCase):
    def test_sorted_compact_and_stable(self):
        a = {"b": 1, "a": {"y": [3, {"d": 1, "c": 2}], "x": None}}
        b = {"a": {"x": None, "y": [3, {"c": 2, "d": 1}]}, "b": 1}
        self.assertEqual(lesson.canonical_json(a), '{"a":{"x":null,"y":[3,{"c":2,"d":1}]},"b":1}')
        self.assertEqual(lesson.canonical_json(a), lesson.canonical_json(b))

    def test_unicode_is_kept(self):
        self.assertEqual(lesson.canonical_json({"name": "Zoë"}), '{"name":"Zoë"}')

    def test_nan_is_refused(self):
        for bad in (float("nan"), [float("inf")], {"x": float("-inf")}):
            with self.assertRaises(ValueError):
                lesson.canonical_json(bad)


if __name__ == "__main__":
    unittest.main()
