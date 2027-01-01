import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

KEYS = [f"key-{i}" for i in range(5000)]


def ring_of(names, vnodes=200):
    r = lesson.Ring(vnodes)
    for n in names:
        r.add_node(n)
    return r


class RingTest(unittest.TestCase):
    def test_empty(self):
        r = lesson.Ring()
        self.assertIsNone(r.get_node("a"))
        self.assertEqual(r.get_nodes("a", 2), [])

    def test_idempotent_and_deterministic(self):
        r = lesson.Ring()
        r.add_node("a")
        r.add_node("a")
        r.add_node("b")
        r.remove_node("zzz")
        self.assertEqual(sorted(r.nodes), ["a", "b"])
        self.assertEqual([r.get_node(k) for k in KEYS[:50]], [r.get_node(k) for k in KEYS[:50]])

    def test_load_is_spread(self):
        r = ring_of("abcd")
        counts = {}
        for k in KEYS:
            counts[r.get_node(k)] = counts.get(r.get_node(k), 0) + 1
        for n in "abcd":
            self.assertTrue(750 < counts[n] < 1750, counts)

    def test_adding_a_node_moves_about_one_nth_of_keys_only_to_it(self):
        r = ring_of("abcd")
        before = [r.get_node(k) for k in KEYS]
        r.add_node("e")
        moved = 0
        for k, old in zip(KEYS, before):
            new = r.get_node(k)
            if new != old:
                moved += 1
                self.assertEqual(new, "e")
        self.assertTrue(500 < moved < 1500, moved)

    def test_removing_a_node_moves_only_its_keys(self):
        r = ring_of("abc", 100)
        before = [r.get_node(k) for k in KEYS]
        r.remove_node("b")
        for k, old in zip(KEYS, before):
            if old != "b":
                self.assertEqual(r.get_node(k), old)
            else:
                self.assertNotEqual(r.get_node(k), "b")

    def test_get_nodes_returns_distinct_owners_primary_first(self):
        r = ring_of("abc", 50)
        for k in KEYS[:200]:
            owners = r.get_nodes(k, 3)
            self.assertEqual(len(set(owners)), 3)
            self.assertEqual(owners[0], r.get_node(k))
        self.assertEqual(len(r.get_nodes("x", 10)), 3)


if __name__ == "__main__":
    unittest.main()
