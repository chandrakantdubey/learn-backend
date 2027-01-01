import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

import threading
import time


class ExecutorTest(unittest.TestCase):
    def setUp(self):
        self.ex = lesson.IdempotentExecutor()
        self.calls = 0

    def charge(self):
        self.calls += 1
        return {"charge": self.calls}

    def test_repeat_replays_the_first_result(self):
        a = self.ex.execute("k1", "body", self.charge)
        b = self.ex.execute("k1", "body", self.charge)
        self.assertEqual(a, {"charge": 1})
        self.assertEqual(b, {"charge": 1})
        self.assertEqual(self.calls, 1)

    def test_different_keys_run_separately(self):
        self.ex.execute("k1", "body", self.charge)
        self.ex.execute("k2", "body", self.charge)
        self.assertEqual(self.calls, 2)

    def test_same_key_different_body_conflicts(self):
        self.ex.execute("k1", "a", self.charge)
        with self.assertRaises(lesson.KeyConflict):
            self.ex.execute("k1", "b", self.charge)
        self.assertEqual(self.calls, 1)

    def test_failures_are_not_stored(self):
        def boom():
            raise RuntimeError("down")

        with self.assertRaises(RuntimeError):
            self.ex.execute("k1", "body", boom)
        self.assertEqual(self.ex.execute("k1", "other body", self.charge), {"charge": 1})

    def test_concurrent_duplicates_run_once(self):
        started = threading.Event()
        results = []

        def slow():
            self.calls += 1
            started.set()
            time.sleep(0.03)
            return "done"

        def worker():
            results.append(self.ex.execute("k", "body", slow))

        threads = [threading.Thread(target=worker) for _ in range(5)]
        for t in threads:
            t.start()
        for t in threads:
            t.join(5)
        self.assertEqual(self.calls, 1)
        self.assertEqual(results, ["done"] * 5)


if __name__ == "__main__":
    unittest.main()
