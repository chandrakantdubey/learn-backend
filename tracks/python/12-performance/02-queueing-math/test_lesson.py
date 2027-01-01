import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

import math
import random


class QueueingTest(unittest.TestCase):
    def test_littles_law(self):
        self.assertAlmostEqual(lesson.littles_law(200, 0.05), 10)

    def test_pool_size(self):
        self.assertEqual(lesson.pool_size(200, 0.05), 10)
        self.assertEqual(lesson.pool_size(200, 0.05, headroom=0.25), 13)
        self.assertEqual(lesson.pool_size(30, 0.1), 3)
        self.assertEqual(lesson.pool_size(1, 0.001), 1)

    def test_mm1(self):
        r = lesson.mm1(50, 100)
        self.assertTrue(r["stable"])
        self.assertAlmostEqual(r["utilization"], 0.5)
        self.assertAlmostEqual(r["avg_in_system"], 1)
        self.assertAlmostEqual(r["avg_time_in_system"], 0.02)
        self.assertAlmostEqual(r["avg_wait"], 0.01)

    def test_latency_explodes_near_saturation(self):
        self.assertAlmostEqual(lesson.mm1(90, 100)["avg_time_in_system"] / 0.01, 10)
        self.assertAlmostEqual(lesson.mm1(99, 100)["avg_time_in_system"] / 0.01, 100)
        self.assertEqual(lesson.mm1(100, 100), {"utilization": 1.0, "stable": False})
        self.assertFalse(lesson.mm1(120, 100)["stable"])

    def test_simulate_fifo(self):
        r = lesson.simulate_queue([0, 1, 2, 10], [5, 1, 1, 1])
        self.assertEqual(r, {"waits": [0, 4, 4, 0], "departures": [5, 6, 7, 11]})
        self.assertEqual(lesson.simulate_queue([], []), {"waits": [], "departures": []})

    def test_simulation_matches_the_formula(self):
        rng = random.Random(12345)
        t, arrivals, services = 0.0, [], []
        for _ in range(100000):
            t += rng.expovariate(50)
            arrivals.append(t)
            services.append(rng.expovariate(100))
        waits = lesson.simulate_queue(arrivals, services)["waits"]
        self.assertLess(abs(sum(waits) / len(waits) - 0.01), 0.002)


if __name__ == "__main__":
    unittest.main()
