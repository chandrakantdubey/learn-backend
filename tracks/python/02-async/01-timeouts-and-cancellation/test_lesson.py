import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

import asyncio


class TimeoutTest(unittest.IsolatedAsyncioTestCase):
    async def test_returns_the_result_in_time(self):
        async def fn():
            await asyncio.sleep(0.005)
            return "ok"

        self.assertEqual(await lesson.with_timeout(fn, 1), "ok")

    async def test_times_out_and_cancels_the_work(self):
        state = []

        async def slow():
            try:
                await asyncio.sleep(5)
            finally:
                state.append("cleaned up")

        with self.assertRaises(TimeoutError):
            await lesson.with_timeout(slow, 0.02)
        self.assertEqual(state, ["cleaned up"])

    async def test_errors_from_fn_propagate(self):
        async def bad():
            raise KeyError("x")

        with self.assertRaises(KeyError):
            await lesson.with_timeout(bad, 1)


class RaceTest(unittest.IsolatedAsyncioTestCase):
    async def test_first_success_wins_and_losers_are_cancelled(self):
        cleaned = []

        def make(name, delay):
            async def fn():
                try:
                    await asyncio.sleep(delay)
                    return name
                finally:
                    cleaned.append(name)

            return fn

        result = await lesson.race([make("slow", 5), make("fast", 0.005), make("slower", 9)])
        self.assertEqual(result, "fast")
        self.assertEqual(sorted(cleaned), ["fast", "slow", "slower"])

    async def test_failures_are_ignored_while_others_run(self):
        async def fails():
            raise ConnectionError("down")

        async def works():
            await asyncio.sleep(0.01)
            return "b"

        self.assertEqual(await lesson.race([fails, works]), "b")

    async def test_all_failures(self):
        async def fail_a():
            raise KeyError("a")

        async def fail_b():
            await asyncio.sleep(0.005)
            raise ValueError("b")

        with self.assertRaises(lesson.AllFailed) as ctx:
            await lesson.race([fail_a, fail_b])
        self.assertEqual([type(e) for e in ctx.exception.errors], [KeyError, ValueError])
        with self.assertRaises(lesson.AllFailed):
            await lesson.race([])


if __name__ == "__main__":
    unittest.main()
