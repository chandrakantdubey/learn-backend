import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

import threading
import time


class TrackerTest(unittest.TestCase):
    def test_counts_work(self):
        t = lesson.Tracker()
        self.assertTrue(t.start())
        self.assertTrue(t.start())
        self.assertEqual(t.in_flight, 2)
        t.finish()
        self.assertEqual(t.in_flight, 1)

    def test_finish_without_start_raises(self):
        with self.assertRaisesRegex(RuntimeError, "in flight"):
            lesson.Tracker().finish()

    def test_idle_shutdown_returns_at_once(self):
        t = lesson.Tracker()
        began = time.monotonic()
        self.assertEqual(t.shutdown(5), "drained")
        self.assertLess(time.monotonic() - began, 1)
        self.assertTrue(t.draining)

    def test_new_work_is_refused_while_draining(self):
        t = lesson.Tracker()
        t.shutdown(0)
        self.assertFalse(t.start())
        self.assertEqual(t.in_flight, 0)

    def test_waits_for_in_flight_work(self):
        t = lesson.Tracker()
        t.start()
        t.start()
        threading.Timer(0.02, t.finish).start()
        threading.Timer(0.04, t.finish).start()
        self.assertEqual(t.shutdown(2), "drained")
        self.assertEqual(t.in_flight, 0)

    def test_times_out_when_work_never_finishes(self):
        t = lesson.Tracker()
        t.start()
        began = time.monotonic()
        self.assertEqual(t.shutdown(0.05), "timeout")
        self.assertGreaterEqual(time.monotonic() - began, 0.04)
        self.assertEqual(t.in_flight, 1)
        self.assertFalse(t.start())
        t.finish()
        self.assertEqual(t.shutdown(1), "drained")


if __name__ == "__main__":
    unittest.main()
