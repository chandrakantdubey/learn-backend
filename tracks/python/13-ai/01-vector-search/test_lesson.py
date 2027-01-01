import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

class CosineTest(unittest.TestCase):
    def test_basic_cases(self):
        self.assertAlmostEqual(lesson.cosine_similarity([1, 2, 3], [1, 2, 3]), 1)
        self.assertAlmostEqual(lesson.cosine_similarity([1, 0], [0, 1]), 0)
        self.assertAlmostEqual(lesson.cosine_similarity([1, 1], [-1, -1]), -1)
        self.assertAlmostEqual(lesson.cosine_similarity([1, 2], [10, 20]), 1)

    def test_zero_vectors_and_length_mismatch(self):
        self.assertEqual(lesson.cosine_similarity([0, 0], [1, 2]), 0)
        self.assertEqual(lesson.cosine_similarity([0, 0], [0, 0]), 0)
        with self.assertRaises(ValueError):
            lesson.cosine_similarity([1], [1, 2])


def sample():
    index = lesson.VectorIndex(2)
    index.add("east", [1, 0], {"lang": "en", "tenant": "a"})
    index.add("north", [0, 1], {"lang": "fr", "tenant": "a"})
    index.add("northeast", [1, 1], {"lang": "en", "tenant": "b"})
    index.add("west", [-1, 0], {"lang": "en", "tenant": "b"})
    return index


class IndexTest(unittest.TestCase):
    def test_nearest_best_first(self):
        hits = sample().search([1, 0.1], 2)
        self.assertEqual([h["id"] for h in hits], ["east", "northeast"])
        self.assertGreater(hits[0]["score"], hits[1]["score"])
        self.assertEqual(hits[0]["metadata"], {"lang": "en", "tenant": "a"})

    def test_ties_break_by_id(self):
        index = lesson.VectorIndex(2)
        index.add("b", [1, 0])
        index.add("a", [2, 0])
        index.add("c", [3, 0])
        self.assertEqual([h["id"] for h in index.search([1, 0], 3)], ["a", "b", "c"])

    def test_filter_is_applied_before_ranking(self):
        hits = sample().search([1, 0], 2, filter=lambda m: m["tenant"] == "b")
        self.assertEqual([h["id"] for h in hits], ["northeast", "west"])

    def test_add_replaces_remove_removes_and_k_bounds(self):
        index = sample()
        index.add("east", [0, 1], {})
        self.assertEqual(index.size, 4)
        self.assertEqual(index.search([0, 1], 1)[0]["id"], "east")
        self.assertTrue(index.remove("east"))
        self.assertFalse(index.remove("east"))
        self.assertEqual(index.search([1, 0], 0), [])
        self.assertEqual(len(index.search([1, 0], 100)), 3)

    def test_dimension_checks_and_defensive_copy(self):
        index = lesson.VectorIndex(2)
        with self.assertRaises(ValueError):
            index.add("x", [1, 2, 3])
        with self.assertRaises(ValueError):
            index.search([1], 1)
        v = [1, 0]
        index.add("x", v)
        v[0] = -1
        self.assertAlmostEqual(index.search([1, 0], 1)[0]["score"], 1)


if __name__ == "__main__":
    unittest.main()
