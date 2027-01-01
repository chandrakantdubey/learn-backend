import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

class EmitterTest(unittest.TestCase):
    def test_listeners_run_in_order_with_args(self):
        e, seen = lesson.EventEmitter(), []
        e.on("x", lambda *a: seen.append(("a", a)))
        e.on("x", lambda *a: seen.append(("b", a)))
        self.assertTrue(e.emit("x", 1, 2))
        self.assertEqual(seen, [("a", (1, 2)), ("b", (1, 2))])

    def test_emit_without_listeners(self):
        self.assertFalse(lesson.EventEmitter().emit("nobody"))

    def test_unsubscribe(self):
        e, seen = lesson.EventEmitter(), []
        off = e.on("x", lambda: seen.append(1))
        e.emit("x")
        off()
        off()
        e.emit("x")
        self.assertEqual(seen, [1])
        self.assertEqual(e.listener_count("x"), 0)

    def test_once(self):
        e, seen = lesson.EventEmitter(), []
        e.once("x", lambda: seen.append(1))
        self.assertTrue(e.emit("x"))
        self.assertFalse(e.emit("x"))
        self.assertEqual(seen, [1])

    def test_off_removes_the_earliest_registration_only(self):
        e, seen = lesson.EventEmitter(), []

        def fn():
            seen.append(1)

        e.on("x", fn)
        e.on("x", fn)
        self.assertTrue(e.off("x", fn))
        e.emit("x")
        self.assertEqual(seen, [1])
        self.assertFalse(e.off("y", fn))

    def test_listeners_changed_during_emit_apply_to_the_next_emit(self):
        e, seen = lesson.EventEmitter(), []

        def first():
            seen.append("first")
            e.on("x", lambda: seen.append("added"))
            e.off("x", second)

        def second():
            seen.append("second")

        e.on("x", first)
        e.on("x", second)
        e.emit("x")
        self.assertEqual(seen, ["first", "second"])
        e.emit("x")
        self.assertEqual(seen[2:], ["first", "added"])

    def test_exception_stops_later_listeners(self):
        e, seen = lesson.EventEmitter(), []

        def boom():
            raise RuntimeError("bad")

        e.on("x", boom)
        e.on("x", lambda: seen.append("never"))
        with self.assertRaises(RuntimeError):
            e.emit("x")
        self.assertEqual(seen, [])

    def test_events_are_independent(self):
        e, seen = lesson.EventEmitter(), []
        e.on("a", lambda: seen.append("a"))
        e.emit("b")
        self.assertEqual(seen, [])
        self.assertEqual((e.listener_count("a"), e.listener_count("b")), (1, 0))


if __name__ == "__main__":
    unittest.main()
