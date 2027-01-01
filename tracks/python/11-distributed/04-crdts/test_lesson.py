import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

class CounterTest(unittest.TestCase):
    def test_g_counter_converges_idempotently(self):
        a, b = lesson.GCounter("a"), lesson.GCounter("b")
        a.increment(3)
        b.increment(4)
        a.merge(b)
        b.merge(a)
        a.merge(b)
        self.assertEqual((a.value, b.value, a.state), (7, 7, {"a": 3, "b": 4}))
        with self.assertRaises(ValueError):
            a.increment(-1)

    def test_g_counter_merge_does_not_alias(self):
        a, b = lesson.GCounter("a"), lesson.GCounter("b")
        b.increment(1)
        a.merge(b)
        b.increment(5)
        self.assertEqual(a.value, 1)
        a.state["b"] = 99
        self.assertEqual(a.value, 1)

    def test_merge_order_does_not_matter(self):
        reps = [lesson.GCounter(n) for n in "abc"]
        for i, r in enumerate(reps):
            r.increment(i + 1)
        x, y = lesson.GCounter("x"), lesson.GCounter("y")
        for r in reps:
            x.merge(r)
        for r in reversed(reps):
            y.merge(r)
        self.assertEqual(x.value, y.value)
        self.assertEqual(x.value, 6)

    def test_pn_counter(self):
        a, b = lesson.PNCounter("a"), lesson.PNCounter("b")
        a.increment(10)
        b.decrement(3)
        a.merge(b)
        b.merge(a)
        self.assertEqual((a.value, b.value), (7, 7))


class RegisterTest(unittest.TestCase):
    def test_latest_wins_and_ties_break_by_replica(self):
        clock = {"a": 1, "b": 2}
        a = lesson.LWWRegister("a", lambda: clock["a"])
        b = lesson.LWWRegister("b", lambda: clock["b"])
        self.assertIsNone(a.value)
        a.set("old")
        b.set("new")
        a.merge(b)
        b.merge(a)
        self.assertEqual((a.value, b.value), ("new", "new"))
        clock["a"] = clock["b"] = 5
        a.set("from-a")
        b.set("from-b")
        a.merge(b)
        b.merge(a)
        self.assertEqual((a.value, b.value), ("from-b", "from-b"))


class ORSetTest(unittest.TestCase):
    def test_basic(self):
        s = lesson.ORSet("a")
        s.add("x")
        s.add("y")
        s.remove("x")
        self.assertEqual((s.has("x"), s.values), (False, {"y"}))
        s.add("x")
        self.assertTrue(s.has("x"))

    def test_concurrent_add_survives_remove(self):
        a, b = lesson.ORSet("a"), lesson.ORSet("b")
        a.add("x")
        b.merge(a)
        b.remove("x")
        a.add("x")
        a.merge(b)
        b.merge(a)
        self.assertTrue(a.has("x") and b.has("x"))

    def test_observed_remove_propagates(self):
        a, b = lesson.ORSet("a"), lesson.ORSet("b")
        a.add("x")
        b.merge(a)
        b.remove("x")
        a.merge(b)
        self.assertFalse(a.has("x"))


if __name__ == "__main__":
    unittest.main()
