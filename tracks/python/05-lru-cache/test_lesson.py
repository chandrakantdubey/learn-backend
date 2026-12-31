import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from loader import load

lesson = load(__file__)


class CacheTest(unittest.TestCase):
    def setUp(self):
        self.t = 0
        self.cache = lesson.Cache(2, 10, lambda: self.t)

    def test_basic(self):
        self.cache.set("a", 1)
        self.assertEqual(self.cache.get("a"), 1)
        self.assertEqual(self.cache.get("x", "dflt"), "dflt")
        self.assertTrue(self.cache.has("a"))
        self.assertTrue(self.cache.delete("a"))
        self.assertFalse(self.cache.delete("a"))

    def test_ttl_and_hits_do_not_extend_it(self):
        self.cache.set("a", 1)
        self.t = 9
        self.assertEqual(self.cache.get("a"), 1)
        self.t = 10
        self.assertIsNone(self.cache.get("a"))
        self.assertEqual(self.cache.size, 0)

    def test_per_entry_ttl(self):
        self.cache.set("short", 1, ttl=1)
        self.cache.set("long", 2, ttl=100)
        self.t = 5
        self.assertFalse(self.cache.has("short"))
        self.assertTrue(self.cache.has("long"))

    def test_evicts_least_recently_used(self):
        self.cache.set("a", 1)
        self.cache.set("b", 2)
        self.cache.get("a")
        self.cache.set("c", 3)
        self.assertFalse(self.cache.has("b"))
        self.assertTrue(self.cache.has("a"))
        self.assertTrue(self.cache.has("c"))

    def test_has_does_not_change_recency(self):
        self.cache.set("a", 1)
        self.cache.set("b", 2)
        self.cache.has("a")
        self.cache.set("c", 3)
        self.assertFalse(self.cache.has("a"))

    def test_expired_entries_are_dropped_before_live_ones_are_evicted(self):
        self.cache.set("old", 1, ttl=1)
        self.cache.set("live", 2)
        self.t = 2
        self.cache.set("new", 3)
        self.assertTrue(self.cache.has("live"))
        self.assertEqual(self.cache.size, 2)

    def test_overwrite_refreshes_ttl_and_does_not_evict(self):
        self.cache.set("a", 1)
        self.cache.set("b", 2)
        self.t = 8
        self.cache.set("a", 10)
        self.assertEqual(self.cache.size, 2)
        self.t = 12
        self.assertEqual(self.cache.get("a"), 10)
        self.assertIsNone(self.cache.get("b"))


if __name__ == "__main__":
    unittest.main()
