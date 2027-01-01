import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

class OutboxTest(unittest.TestCase):
    def test_data_and_events_commit_together(self):
        s = lesson.Store()

        def place(tx):
            tx.set("order:1", {"total": 10})
            tx.emit("order.placed", {"id": 1})
            tx.emit("email.queued", {"to": "a@x.com"})

        s.transaction(place)
        self.assertEqual(s.get("order:1"), {"total": 10})
        self.assertEqual(s.pending, 2)

    def test_failed_transaction_applies_nothing(self):
        s = lesson.Store()

        def bad(tx):
            tx.set("k", 1)
            tx.emit("t", {})
            raise RuntimeError("rollback")

        with self.assertRaises(RuntimeError):
            s.transaction(bad)
        self.assertIsNone(s.get("k"))
        self.assertEqual(s.pending, 0)

    def test_writes_are_invisible_until_commit(self):
        s = lesson.Store()
        seen = []

        def peek(tx):
            tx.set("k", 1)
            seen.append(s.get("k"))

        s.transaction(peek)
        self.assertEqual(seen, [None])
        self.assertEqual(s.get("k"), 1)

    def test_relay_publishes_in_order_once(self):
        s = lesson.Store()
        for n in range(3):
            s.transaction(lambda tx, n=n: tx.emit("t", {"n": n}))
        published = []
        self.assertEqual(s.relay(published.append), 3)
        self.assertEqual([e["id"] for e in published], [1, 2, 3])
        self.assertEqual(published[0], {"id": 1, "topic": "t", "payload": {"n": 0}})
        self.assertEqual(s.relay(published.append), 0)
        self.assertEqual(s.pending, 0)

    def test_relay_failure_keeps_the_rest_pending_and_retries(self):
        s = lesson.Store()
        for n in range(3):
            s.transaction(lambda tx, n=n: tx.emit("t", {"n": n}))
        published, failed = [], []

        def flaky(event):
            if event["id"] == 2 and not failed:
                failed.append(1)
                raise ConnectionError("broker down")
            published.append(event["id"])

        with self.assertRaises(ConnectionError):
            s.relay(flaky)
        self.assertEqual((published, s.pending), ([1], 2))
        self.assertEqual(s.relay(flaky), 2)
        self.assertEqual(published, [1, 2, 3])

    def test_payloads_are_copied(self):
        s = lesson.Store()
        payload = {"items": [1]}
        s.transaction(lambda tx: tx.emit("t", payload))
        payload["items"].append(2)
        got = []
        s.relay(got.append)
        self.assertEqual(got[0]["payload"], {"items": [1]})


class InboxTest(unittest.TestCase):
    def test_duplicates_are_skipped(self):
        inbox, calls = lesson.Inbox(), []
        self.assertEqual(inbox.process("m1", lambda: calls.append(1)), "processed")
        self.assertEqual(inbox.process("m1", lambda: calls.append(2)), "duplicate")
        self.assertEqual(inbox.process("m2", lambda: calls.append(3)), "processed")
        self.assertEqual(calls, [1, 3])

    def test_failed_handler_is_not_recorded(self):
        inbox, calls = lesson.Inbox(), []

        def boom():
            raise ValueError("bad")

        with self.assertRaises(ValueError):
            inbox.process("m1", boom)
        self.assertEqual(inbox.process("m1", lambda: calls.append("retry")), "processed")
        self.assertEqual(calls, ["retry"])


if __name__ == "__main__":
    unittest.main()
