import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)


def ok():
    return "ok"


def fail():
    raise IOError("down")


class BreakerTest(unittest.TestCase):
    def setUp(self):
        self.t = 0
        self.b = lesson.CircuitBreaker(3, 10, lambda: self.t)

    def trip(self):
        for _ in range(3):
            with self.assertRaises(IOError):
                self.b.call(fail)

    def test_closed_passes_calls_through(self):
        self.assertEqual(self.b.call(ok), "ok")
        self.assertEqual(self.b.state, "closed")

    def test_opens_after_consecutive_failures_then_fails_fast(self):
        self.trip()
        self.assertEqual(self.b.state, "open")
        calls = []
        with self.assertRaises(lesson.CircuitOpenError):
            self.b.call(lambda: calls.append(1))
        self.assertEqual(calls, [])

    def test_success_resets_the_failure_count(self):
        for _ in range(2):
            with self.assertRaises(IOError):
                self.b.call(fail)
        self.b.call(ok)
        for _ in range(2):
            with self.assertRaises(IOError):
                self.b.call(fail)
        self.assertEqual(self.b.state, "closed")

    def test_half_open_success_closes(self):
        self.trip()
        self.t = 10
        self.assertEqual(self.b.state, "half_open")
        self.assertEqual(self.b.call(ok), "ok")
        self.assertEqual(self.b.state, "closed")

    def test_half_open_failure_reopens_and_restarts_timer(self):
        self.trip()
        self.t = 10
        with self.assertRaises(IOError):
            self.b.call(fail)
        self.assertEqual(self.b.state, "open")
        self.t = 19
        self.assertEqual(self.b.state, "open")
        self.t = 20
        self.assertEqual(self.b.state, "half_open")

    def test_only_one_probe_while_half_open(self):
        self.trip()
        self.t = 10
        seen = []

        def probe():
            seen.append(self.b.state)
            with self.assertRaises(lesson.CircuitOpenError):
                self.b.call(ok)
            return "probe"

        self.assertEqual(self.b.call(probe), "probe")
        self.assertEqual(self.b.state, "closed")


if __name__ == "__main__":
    unittest.main()
