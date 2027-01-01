import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

def ok():
    return None


def broken(message):
    def fn():
        raise ConnectionError(message)

    return fn


class HealthTest(unittest.TestCase):
    def test_all_up(self):
        r = lesson.run_health([{"name": "db", "fn": ok}, {"name": "cache", "fn": ok, "critical": False}])
        self.assertEqual(r, {"status": "ok", "checks": {"db": {"status": "up"}, "cache": {"status": "up"}}})
        self.assertEqual(lesson.http_status(r), 200)

    def test_critical_failure_is_down(self):
        r = lesson.run_health([{"name": "db", "fn": broken("refused")}, {"name": "cache", "fn": ok}])
        self.assertEqual(r["status"], "down")
        self.assertEqual(r["checks"]["db"], {"status": "down", "error": "refused"})
        self.assertEqual(lesson.http_status(r), 503)

    def test_non_critical_failure_is_degraded_but_still_serves(self):
        r = lesson.run_health([{"name": "db", "fn": ok}, {"name": "recs", "fn": broken("slow"), "critical": False}])
        self.assertEqual(r["status"], "degraded")
        self.assertEqual(lesson.http_status(r), 200)

    def test_critical_beats_non_critical(self):
        r = lesson.run_health([{"name": "a", "fn": broken("x"), "critical": False}, {"name": "b", "fn": broken("y")}])
        self.assertEqual(r["status"], "down")

    def test_every_check_runs_after_a_failure(self):
        calls = []
        lesson.run_health([
            {"name": "a", "fn": broken("x")},
            {"name": "b", "fn": lambda: calls.append("b")},
        ])
        self.assertEqual(calls, ["b"])

    def test_empty_and_duplicates_and_liveness(self):
        self.assertEqual(lesson.run_health([]), {"status": "ok", "checks": {}})
        with self.assertRaises(ValueError):
            lesson.run_health([{"name": "a", "fn": ok}, {"name": "a", "fn": ok}])
        self.assertEqual(lesson.liveness(), {"status": "ok"})


if __name__ == "__main__":
    unittest.main()
