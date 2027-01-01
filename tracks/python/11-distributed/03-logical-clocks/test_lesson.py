import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

class ClockTest(unittest.TestCase):
    def test_lamport(self):
        c = lesson.Lamport()
        self.assertEqual(c.time, 0)
        self.assertEqual(c.tick(), 1)
        self.assertEqual(c.send(), 2)
        self.assertEqual(c.receive(10), 11)
        self.assertEqual(c.receive(3), 12)
        self.assertEqual(c.time, 12)

    def test_vector_send_returns_a_copy(self):
        a = lesson.Vector("a")
        sent = a.send()
        self.assertEqual(sent, {"a": 1})
        sent["a"] = 99
        self.assertEqual(a.snapshot(), {"a": 1})

    def test_vector_receive_merges_then_increments(self):
        a, b = lesson.Vector("a"), lesson.Vector("b")
        a.tick()
        a.tick()
        b.tick()
        b.receive(a.send())
        self.assertEqual(b.snapshot(), {"a": 3, "b": 2})

    def test_compare(self):
        c = lesson.compare_vectors
        self.assertEqual(c({}, {}), "equal")
        self.assertEqual(c({"a": 1}, {"a": 2}), "before")
        self.assertEqual(c({"a": 2, "b": 1}, {"a": 1}), "after")
        self.assertEqual(c({"a": 1}, {"a": 1, "b": 1}), "before")
        self.assertEqual(c({"a": 2}, {"b": 1}), "concurrent")

    def test_causality_and_concurrency(self):
        a, b, c = lesson.Vector("a"), lesson.Vector("b"), lesson.Vector("c")
        m = a.send()
        b.receive(m)
        self.assertEqual(lesson.compare_vectors(m, b.snapshot()), "before")
        c.tick()
        self.assertEqual(lesson.compare_vectors(b.snapshot(), c.snapshot()), "concurrent")


if __name__ == "__main__":
    unittest.main()
