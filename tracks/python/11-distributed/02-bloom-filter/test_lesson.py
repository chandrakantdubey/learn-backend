import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

class BloomTest(unittest.TestCase):
    def test_optimal_params(self):
        self.assertEqual(lesson.optimal_params(1000, 0.01), (9586, 7))
        self.assertEqual(lesson.optimal_params(100, 0.1), (480, 4))

    def test_no_false_negatives(self):
        bits, hashes = lesson.optimal_params(2000, 0.01)
        b = lesson.Bloom(bits, hashes)
        for i in range(2000):
            b.add(f"user-{i}")
        self.assertTrue(all(b.has(f"user-{i}") for i in range(2000)))

    def test_false_positive_rate_near_target(self):
        bits, hashes = lesson.optimal_params(2000, 0.01)
        b = lesson.Bloom(bits, hashes)
        for i in range(2000):
            b.add(f"user-{i}")
        fp = sum(b.has(f"other-{i}") for i in range(10000))
        self.assertLess(fp / 10000, 0.02)

    def test_empty_and_bits_set(self):
        b = lesson.Bloom(10000, 4)
        self.assertFalse(b.has("a"))
        self.assertEqual(b.bits_set, 0)
        b.add("x")
        once = b.bits_set
        self.assertTrue(1 <= once <= 4)
        b.add("x")
        self.assertEqual(b.bits_set, once)


if __name__ == "__main__":
    unittest.main()
