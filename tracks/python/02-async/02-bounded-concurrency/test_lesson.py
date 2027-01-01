import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

import asyncio


class MapLimitTest(unittest.IsolatedAsyncioTestCase):
    async def test_results_keep_input_order(self):
        async def fn(x):
            await asyncio.sleep((5 - x) * 0.002)
            return x * 10

        self.assertEqual(await lesson.map_limit([1, 2, 3, 4], fn, 4), [10, 20, 30, 40])

    async def test_never_exceeds_the_limit_but_uses_it(self):
        running = peak = 0

        async def fn(x):
            nonlocal running, peak
            running += 1
            peak = max(peak, running)
            await asyncio.sleep(0.003)
            running -= 1
            return x

        await lesson.map_limit(range(12), fn, 3)
        self.assertEqual(peak, 3)

    async def test_empty_and_invalid_limit(self):
        async def fn(x):
            return x

        self.assertEqual(await lesson.map_limit([], fn, 2), [])
        with self.assertRaises(ValueError):
            await lesson.map_limit([1], fn, 0)

    async def test_first_error_propagates_and_later_items_never_start(self):
        started = []

        async def fn(x):
            started.append(x)
            await asyncio.sleep(0.002)
            if x == 1:
                raise KeyError("boom")
            return x

        with self.assertRaises(KeyError):
            await lesson.map_limit(range(10), fn, 2)
        await asyncio.sleep(0.02)
        self.assertLess(len(started), 10)
        self.assertNotIn(9, started)


if __name__ == "__main__":
    unittest.main()
