import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

class OnceTest(unittest.TestCase):
    def test_runs_once_and_ignores_later_arguments(self):
        calls = []
        init = lesson.once(lambda x: calls.append(x) or f"ready {x}")
        self.assertEqual(init(1), "ready 1")
        self.assertEqual(init(2), "ready 1")
        self.assertEqual(calls, [1])

    def test_failure_is_remembered(self):
        calls = []

        def boom():
            calls.append(1)
            raise RuntimeError("no config")

        f = lesson.once(boom)
        with self.assertRaises(RuntimeError) as first:
            f()
        with self.assertRaises(RuntimeError) as second:
            f()
        self.assertIs(first.exception, second.exception)
        self.assertEqual(calls, [1])


class MemoizeTest(unittest.TestCase):
    def test_caches_by_arguments(self):
        @lesson.memoize
        def square(x, scale=1):
            return x * x * scale

        self.assertEqual([square(3), square(3), square(4), square(3, scale=2), square(3, scale=2)], [9, 9, 16, 18, 18])
        self.assertEqual(square.calls, 3)
        square.clear()
        square(3)
        self.assertEqual(square.calls, 4)

    def test_kwargs_order_does_not_matter(self):
        f = lesson.memoize(lambda **kw: sorted(kw))
        f(a=1, b=2)
        f(b=2, a=1)
        self.assertEqual(f.calls, 1)


class TtlCacheTest(unittest.TestCase):
    def test_expires_after_ttl(self):
        t = [0.0]
        calls = []

        @lesson.ttl_cache(10, now=lambda: t[0])
        def price(sku):
            calls.append(sku)
            return len(calls)

        self.assertEqual(price("a"), 1)
        t[0] = 9.9
        self.assertEqual(price("a"), 1)
        self.assertEqual(price("b"), 2)
        t[0] = 10
        self.assertEqual(price("a"), 3)
        self.assertEqual(price.__name__, "price")

    def test_errors_are_not_cached(self):
        attempts = []

        @lesson.ttl_cache(60, now=lambda: 0)
        def flaky():
            attempts.append(1)
            if len(attempts) == 1:
                raise ConnectionError("down")
            return "ok"

        with self.assertRaises(ConnectionError):
            flaky()
        self.assertEqual(flaky(), "ok")
        self.assertEqual(flaky(), "ok")
        self.assertEqual(len(attempts), 2)


class IdGeneratorTest(unittest.TestCase):
    def test_independent_counters(self):
        a, b = lesson.id_generator("ord"), lesson.id_generator("usr")
        self.assertEqual([a(), a(), b(), a()], ["ord-1", "ord-2", "usr-1", "ord-3"])


if __name__ == "__main__":
    unittest.main()
