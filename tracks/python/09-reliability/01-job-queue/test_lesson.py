import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

class QueueTest(unittest.TestCase):
    def setUp(self):
        self.t = 0
        self.q = lesson.JobQueue(3, 10, 30, lambda: self.t)

    def test_fifo_and_ack(self):
        a, b = self.q.enqueue("a"), self.q.enqueue("b")
        self.assertEqual((a, b), (1, 2))
        self.assertEqual(self.q.reserve(), {"id": 1, "payload": "a", "attempts": 1})
        self.assertEqual(self.q.reserve()["payload"], "b")
        self.assertIsNone(self.q.reserve())
        self.q.ack(1)
        self.assertEqual(self.q.pending, 1)

    def test_ack_requires_a_reservation(self):
        job = self.q.enqueue("a")
        with self.assertRaises(KeyError):
            self.q.ack(job)
        with self.assertRaises(KeyError):
            self.q.nack(99)

    def test_nack_backs_off_exponentially(self):
        self.q.enqueue("a")
        j = self.q.reserve()
        self.q.nack(j["id"], "e1")
        self.assertIsNone(self.q.reserve())
        self.t = 9
        self.assertIsNone(self.q.reserve())
        self.t = 10
        j = self.q.reserve()
        self.assertEqual(j["attempts"], 2)
        self.q.nack(j["id"], "e2")
        self.t = 29
        self.assertIsNone(self.q.reserve())
        self.t = 30
        self.assertEqual(self.q.reserve()["attempts"], 3)

    def test_dead_letter_after_max_attempts(self):
        self.q.enqueue("poison")
        for n in range(3):
            self.t += 1000
            j = self.q.reserve()
            self.assertEqual(j["attempts"], n + 1)
            self.q.nack(j["id"], f"boom {n + 1}")
        self.assertEqual(self.q.dead(), [{"id": 1, "payload": "poison", "attempts": 3, "error": "boom 3"}])
        self.assertEqual(self.q.pending, 0)
        self.t += 1000
        self.assertIsNone(self.q.reserve())

    def test_unacked_job_returns_after_the_visibility_timeout(self):
        self.q.enqueue("a")
        self.q.reserve()
        self.t = 29
        self.assertIsNone(self.q.reserve())
        self.t = 30
        again = self.q.reserve()
        self.assertEqual(again["attempts"], 2)

    def test_timeouts_also_dead_letter(self):
        self.q.enqueue("a")
        for _ in range(3):
            self.q.reserve()
            self.t += 30
        self.assertIsNone(self.q.reserve())
        self.assertEqual(self.q.dead(), [{"id": 1, "payload": "a", "attempts": 3, "error": "timeout"}])

    def test_late_ack_after_release_is_rejected(self):
        self.q.enqueue("a")
        j = self.q.reserve()
        self.t = 30
        self.q.reserve()
        self.q.ack(j["id"])  # still reserved by the second delivery
        with self.assertRaises(KeyError):
            self.q.ack(j["id"])


if __name__ == "__main__":
    unittest.main()
