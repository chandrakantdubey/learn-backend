import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

SCHEMA = {
    "name": {"type": "string", "required": True, "min_length": 2, "max_length": 5},
    "age": {"type": "int", "min": 0, "max": 120},
    "admin": {"type": "bool", "default": False},
}


class ValidateTest(unittest.TestCase):
    def test_valid_input_is_cleaned(self):
        r = lesson.validate(SCHEMA, {"name": "  Ann ", "age": 30, "extra": "dropped"})
        self.assertEqual(r, {"ok": True, "value": {"name": "Ann", "age": 30, "admin": False}, "errors": {}})

    def test_optional_missing_is_left_out(self):
        r = lesson.validate(SCHEMA, {"name": "Bob"})
        self.assertNotIn("age", r["value"])

    def test_all_errors_reported_together(self):
        r = lesson.validate(SCHEMA, {"age": 200, "admin": "yes"})
        self.assertFalse(r["ok"])
        self.assertEqual(r["value"], {})
        self.assertEqual(r["errors"], {"name": "required", "age": "max", "admin": "type"})

    def test_bool_is_not_an_int(self):
        self.assertEqual(lesson.validate(SCHEMA, {"name": "Bob", "age": True})["errors"], {"age": "type"})

    def test_string_limits_after_trim(self):
        self.assertEqual(lesson.validate(SCHEMA, {"name": " a "})["errors"], {"name": "min_length"})
        self.assertEqual(lesson.validate(SCHEMA, {"name": "abcdef"})["errors"], {"name": "max_length"})

    def test_wrong_type(self):
        self.assertEqual(lesson.validate(SCHEMA, {"name": 5})["errors"], {"name": "type"})
        self.assertEqual(lesson.validate(SCHEMA, {"name": "Bob", "age": "3"})["errors"], {"age": "type"})

    def test_null_counts_as_missing(self):
        self.assertEqual(lesson.validate(SCHEMA, {"name": None})["errors"], {"name": "required"})

    def test_min(self):
        self.assertEqual(lesson.validate(SCHEMA, {"name": "Bob", "age": -1})["errors"], {"age": "min"})


if __name__ == "__main__":
    unittest.main()
