import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)


class Clock:
    def __init__(self):
        self.t = 100.0

    def __call__(self):
        return self.t


class BucketTest(unittest.TestCase):
    def setUp(self):
        self.clock = Clock()
        self.bucket = lesson.TokenBucket(3, 1, self.clock)

    def test_starts_full_and_allows_a_burst(self):
        self.assertEqual([self.bucket.allow() for _ in range(4)], [True, True, True, False])

    def test_refills_over_time(self):
        for _ in range(3):
            self.bucket.allow()
        self.clock.t += 1
        self.assertTrue(self.bucket.allow())
        self.assertFalse(self.bucket.allow())

    def test_never_exceeds_capacity(self):
        self.clock.t += 1000
        self.assertEqual([self.bucket.allow() for _ in range(4)], [True, True, True, False])

    def test_fractional_refill(self):
        for _ in range(3):
            self.bucket.allow()
        self.clock.t += 0.5
        self.assertFalse(self.bucket.allow())
        self.clock.t += 0.5
        self.assertTrue(self.bucket.allow())

    def test_cost_and_failed_requests_spend_nothing(self):
        self.assertTrue(self.bucket.allow(2))
        self.assertFalse(self.bucket.allow(2))
        self.assertTrue(self.bucket.allow(1))

    def test_retry_after(self):
        self.assertEqual(self.bucket.retry_after(), 0)
        self.bucket.allow(3)
        self.assertAlmostEqual(self.bucket.retry_after(), 1.0)
        self.clock.t += 0.25
        self.assertAlmostEqual(self.bucket.retry_after(2), 1.75)
        self.assertEqual(self.bucket.retry_after(4), float("inf"))
        self.assertFalse(self.bucket.allow(4))


if __name__ == "__main__":
    unittest.main()
