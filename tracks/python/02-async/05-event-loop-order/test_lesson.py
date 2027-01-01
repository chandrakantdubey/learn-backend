import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

import asyncio

sys.path.insert(0, os.path.dirname(__file__))
import snippets


def run(snippet):
    log = []
    asyncio.run(snippet(log))
    return log


class EventLoopTest(unittest.TestCase):
    def test_snippet_1_create_task_and_sleep_zero(self):
        self.assertTrue(lesson.EXPECTED_1, "fill EXPECTED_1")
        self.assertEqual(lesson.EXPECTED_1, run(snippets.snippet_1))

    def test_snippet_2_direct_await_does_not_switch(self):
        self.assertTrue(lesson.EXPECTED_2, "fill EXPECTED_2")
        self.assertEqual(lesson.EXPECTED_2, run(snippets.snippet_2))

    def test_snippet_3_callbacks_and_tasks_share_the_ready_queue(self):
        self.assertTrue(lesson.EXPECTED_3, "fill EXPECTED_3")
        self.assertEqual(lesson.EXPECTED_3, run(snippets.snippet_3))

    def test_snippet_4_gather_interleaves(self):
        self.assertTrue(lesson.EXPECTED_4, "fill EXPECTED_4")
        self.assertEqual(lesson.EXPECTED_4, run(snippets.snippet_4))


if __name__ == "__main__":
    unittest.main()
