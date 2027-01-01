import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

SCHEMA = {
    "port": {"env": "PORT", "type": "port", "default": 8080},
    "db": {"env": "DATABASE_URL", "type": "string", "required": True},
    "debug": {"env": "DEBUG", "type": "bool", "default": False},
    "workers": {"env": "WORKERS", "type": "int"},
    "hosts": {"env": "ALLOWED_HOSTS", "type": "list"},
}


class ConfigTest(unittest.TestCase):
    def problems(self, env):
        with self.assertRaises(lesson.ConfigError) as ctx:
            lesson.load_config(env, SCHEMA)
        return ctx.exception.problems

    def test_defaults_and_parsing(self):
        cfg = lesson.load_config({"DATABASE_URL": "postgres://x", "DEBUG": "Yes", "WORKERS": "-2", "ALLOWED_HOSTS": " a.com, ,b.com "}, SCHEMA)
        self.assertEqual(cfg, {"port": 8080, "db": "postgres://x", "debug": True, "workers": -2, "hosts": ["a.com", "b.com"]})

    def test_optional_without_default_is_left_out(self):
        cfg = lesson.load_config({"DATABASE_URL": "x"}, SCHEMA)
        self.assertNotIn("workers", cfg)
        self.assertNotIn("hosts", cfg)

    def test_every_problem_is_reported(self):
        self.assertEqual(self.problems({"PORT": "99999", "DEBUG": "maybe", "WORKERS": "1.5"}), {"DATABASE_URL": "missing", "PORT": "invalid", "DEBUG": "invalid", "WORKERS": "invalid"})

    def test_empty_string_counts_as_missing(self):
        self.assertEqual(self.problems({"DATABASE_URL": ""}), {"DATABASE_URL": "missing"})
        cfg = lesson.load_config({"DATABASE_URL": "x", "PORT": ""}, SCHEMA)
        self.assertEqual(cfg["port"], 8080)

    def test_invalid_beats_default(self):
        self.assertEqual(self.problems({"DATABASE_URL": "x", "PORT": "abc"}), {"PORT": "invalid"})

    def test_port_bounds(self):
        for bad in ["0", "65536", "-1", "8o80"]:
            self.assertEqual(self.problems({"DATABASE_URL": "x", "PORT": bad}), {"PORT": "invalid"}, bad)
        self.assertEqual(lesson.load_config({"DATABASE_URL": "x", "PORT": "65535"}, SCHEMA)["port"], 65535)

    def test_bool_spellings(self):
        for raw, want in [("true", True), ("0", False), ("NO", False), ("1", True)]:
            self.assertIs(lesson.load_config({"DATABASE_URL": "x", "DEBUG": raw}, SCHEMA)["debug"], want)


if __name__ == "__main__":
    unittest.main()
