import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

class ComposeTest(unittest.TestCase):
    def test_onion_order(self):
        trace = []

        def tag(name):
            def mw(ctx, next_):
                trace.append(f"{name}:in")
                result = next_()
                trace.append(f"{name}:out")
                return result

            return mw

        run = lesson.compose([tag("a"), tag("b")], lambda ctx: trace.append("final") or "done")
        self.assertEqual(run({}), "done")
        self.assertEqual(trace, ["a:in", "b:in", "final", "b:out", "a:out"])

    def test_no_middleware(self):
        self.assertEqual(lesson.compose([], lambda ctx: ctx["x"] * 2)({"x": 4}), 8)

    def test_short_circuit(self):
        called = []
        run = lesson.compose([lambda ctx, nxt: "denied"], lambda ctx: called.append(1))
        self.assertEqual(run({}), "denied")
        self.assertEqual(called, [])

    def test_middleware_can_change_ctx_and_result(self):
        def add_user(ctx, nxt):
            ctx["user"] = "ann"
            return nxt().upper()

        run = lesson.compose([add_user], lambda ctx: f"hi {ctx['user']}")
        ctx = {}
        self.assertEqual(run(ctx), "HI ANN")
        self.assertEqual(ctx, {"user": "ann"})

    def test_next_twice_raises(self):
        def twice(ctx, nxt):
            nxt()
            nxt()

        with self.assertRaisesRegex(RuntimeError, "multiple times"):
            lesson.compose([twice], lambda ctx: None)({})

    def test_errors_propagate_outward_and_can_be_caught(self):
        def catcher(ctx, nxt):
            try:
                return nxt()
            except ValueError as e:
                return f"caught {e}"

        def boom(ctx):
            raise ValueError("bad")

        self.assertEqual(lesson.compose([catcher], boom)({}), "caught bad")
        with self.assertRaises(ValueError):
            lesson.compose([], boom)({})

    def test_reusable_across_requests(self):
        run = lesson.compose([lambda ctx, nxt: nxt() + 1], lambda ctx: ctx["n"])
        self.assertEqual([run({"n": 1}), run({"n": 5})], [2, 6])


if __name__ == "__main__":
    unittest.main()
