import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

class PercentileTest(unittest.TestCase):
    def test_nearest_rank(self):
        v = list(range(1, 101))
        for p, want in [(50, 50), (95, 95), (99, 99), (100, 100), (0, 1)]:
            self.assertEqual(lesson.percentile(v, p), want)
        self.assertIsNone(lesson.percentile([], 50))
        self.assertEqual(lesson.percentile([7], 99), 7)
        self.assertEqual(lesson.percentile([1, 2, 3, 4], 50), 2)

    def test_histogram_within_bucket_error(self):
        h = lesson.Histogram(1.1)
        values = [5 + i * 2 for i in range(1000)]
        for x in values:
            h.record(x)
        self.assertEqual(h.count, 1000)
        for p in (50, 90, 99):
            exact, approx = lesson.percentile(values, p), h.percentile(p)
            self.assertTrue(exact <= approx <= exact * 1.1 + 1e-9, (p, approx, exact))

    def test_buckets_and_tiny_values(self):
        h = lesson.Histogram(2)
        for v in (0.5, 1, 3, 4, 5):
            h.record(v)
        self.assertEqual(h.buckets, {0: 2, 2: 2, 3: 1})
        self.assertEqual(h.percentile(100), 8)
        self.assertIsNone(lesson.Histogram().percentile(50))

    def test_merge_beats_averaging(self):
        a, b = lesson.Histogram(2), lesson.Histogram(2)
        for _ in range(99):
            a.record(10)
        b.record(1000)
        p99 = a.percentile(99)
        a.merge(b)
        self.assertEqual(a.count, 100)
        self.assertEqual(a.percentile(99), p99)
        self.assertEqual(a.percentile(100), 1024)

    def test_correct_omission(self):
        f = lesson.correct_omission
        self.assertEqual(f([10, 10], 10), [10, 10])
        self.assertEqual(f([35], 10), [35, 25, 15])
        self.assertEqual(f([5, 40], 10), [5, 40, 30, 20, 10])


if __name__ == "__main__":
    unittest.main()
