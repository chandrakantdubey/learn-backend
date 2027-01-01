import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

import asyncio


class Source:
    """An async iterable that records how far ahead of the consumers it got."""

    def __init__(self, n):
        self.n = n
        self.produced = 0

    def __aiter__(self):
        return self._gen()

    async def _gen(self):
        for i in range(self.n):
            self.produced += 1
            yield i


class PipelineTest(unittest.IsolatedAsyncioTestCase):
    async def test_results_in_input_order(self):
        async def handle(x):
            await asyncio.sleep((5 - x % 5) * 0.001)
            return x * 10

        r = await lesson.run_pipeline(Source(12), handle, workers=4)
        self.assertEqual(r, {"results": [x * 10 for x in range(12)], "errors": []})

    async def test_concurrency_is_bounded_and_used(self):
        running = peak = 0

        async def handle(x):
            nonlocal running, peak
            running += 1
            peak = max(peak, running)
            await asyncio.sleep(0.003)
            running -= 1
            return x

        await lesson.run_pipeline(Source(20), handle, workers=3, maxsize=2)
        self.assertEqual(peak, 3)

    async def test_backpressure_limits_how_far_the_producer_runs_ahead(self):
        source = Source(100)
        done = 0
        worst = 0

        async def handle(x):
            nonlocal done, worst
            await asyncio.sleep(0.001)
            worst = max(worst, source.produced - done)
            done += 1
            return x

        await lesson.run_pipeline(source, handle, workers=2, maxsize=3)
        # In flight: at most 2 being handled + 3 queued + 1 waiting in put().
        self.assertLessEqual(worst, 2 + 3 + 1)

    async def test_failures_are_recorded_and_do_not_stop_work(self):
        async def handle(x):
            if x % 4 == 1:
                raise ValueError(f"bad {x}")
            return x

        r = await lesson.run_pipeline(Source(9), handle, workers=2)
        self.assertEqual(r["results"], [0, 2, 3, 4, 6, 7, 8])
        self.assertEqual(r["errors"], [{"index": 1, "error": "bad 1"}, {"index": 5, "error": "bad 5"}])

    async def test_no_tasks_left_running(self):
        before = len(asyncio.all_tasks())

        async def handle(x):
            return x

        await lesson.run_pipeline(Source(5), handle, workers=3)
        await asyncio.sleep(0)
        self.assertEqual(len(asyncio.all_tasks()), before)

    async def test_empty_source_and_invalid_arguments(self):
        async def handle(x):
            return x

        self.assertEqual(await lesson.run_pipeline(Source(0), handle), {"results": [], "errors": []})
        with self.assertRaises(ValueError):
            await lesson.run_pipeline(Source(1), handle, workers=0)
        with self.assertRaises(ValueError):
            await lesson.run_pipeline(Source(1), handle, maxsize=0)


if __name__ == "__main__":
    unittest.main()
