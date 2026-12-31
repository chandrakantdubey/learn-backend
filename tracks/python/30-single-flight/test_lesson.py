import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from loader import load

lesson = load(__file__)

import threading


def run_threads(n, target):
    results = [None] * n
    errors = [None] * n

    def worker(i):
        try:
            results[i] = target()
        except BaseException as e:
            errors[i] = e

    threads = [threading.Thread(target=worker, args=(i,)) for i in range(n)]
    for t in threads:
        t.start()
    return threads, results, errors


class SingleFlightTest(unittest.TestCase):
    def test_sequential_calls_run_again(self):
        sf, calls = lesson.SingleFlight(), []
        self.assertEqual(sf.do("k", lambda: calls.append(1) or "a"), "a")
        self.assertEqual(sf.do("k", lambda: calls.append(2) or "b"), "b")
        self.assertEqual(calls, [1, 2])

    def test_concurrent_calls_share_one_execution(self):
        sf = lesson.SingleFlight()
        started, release, count = threading.Event(), threading.Event(), []

        def slow():
            count.append(1)
            started.set()
            release.wait(5)
            return "value"

        leader, lres, _ = run_threads(1, lambda: sf.do("k", slow))
        started.wait(2)
        waiters, wres, _ = run_threads(4, lambda: sf.do("k", lambda: count.append("dup") or "other"))
        for _ in range(100):  # let the waiters reach the call table
            threading.Event().wait(0.001)
        release.set()
        for t in leader + waiters:
            t.join(5)
        self.assertEqual(count, [1])
        self.assertEqual(lres + wres, ["value"] * 5)

    def test_errors_reach_every_waiter(self):
        sf = lesson.SingleFlight()
        started, release = threading.Event(), threading.Event()

        def failing():
            started.set()
            release.wait(5)
            raise KeyError("boom")

        leader, _, lerr = run_threads(1, lambda: sf.do("k", failing))
        started.wait(2)
        waiters, _, werr = run_threads(3, lambda: sf.do("k", lambda: "nope"))
        for _ in range(100):
            threading.Event().wait(0.001)
        release.set()
        for t in leader + waiters:
            t.join(5)
        self.assertTrue(all(isinstance(e, KeyError) for e in lerr + werr))
        self.assertEqual(sf.do("k", lambda: "recovered"), "recovered")

    def test_different_keys_do_not_block_each_other(self):
        sf = lesson.SingleFlight()
        started, release = threading.Event(), threading.Event()
        slow, _, _ = run_threads(1, lambda: sf.do("slow", lambda: (started.set(), release.wait(5))))
        started.wait(2)
        self.assertEqual(sf.do("fast", lambda: "done"), "done")
        release.set()
        slow[0].join(5)


if __name__ == "__main__":
    unittest.main()
