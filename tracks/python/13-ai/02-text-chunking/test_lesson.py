import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

def words(n):
    return " ".join(f"w{i}" for i in range(n))


class ChunkTest(unittest.TestCase):
    def test_plain_chunks(self):
        self.assertEqual(lesson.chunk_text(words(10), 4), [
            {"text": "w0 w1 w2 w3", "start": 0, "end": 4},
            {"text": "w4 w5 w6 w7", "start": 4, "end": 8},
            {"text": "w8 w9", "start": 8, "end": 10},
        ])

    def test_overlap(self):
        chunks = lesson.chunk_text(words(10), 4, overlap=2)
        self.assertEqual([(c["start"], c["end"]) for c in chunks], [(0, 4), (2, 6), (4, 8), (6, 10)])
        self.assertEqual(chunks[1]["text"], "w2 w3 w4 w5")

    def test_last_chunk_is_not_a_repeat(self):
        chunks = lesson.chunk_text(words(8), 4, overlap=2)
        self.assertEqual([(c["start"], c["end"]) for c in chunks], [(0, 4), (2, 6), (4, 8)])

    def test_short_and_empty_input(self):
        self.assertEqual(lesson.chunk_text("", 3), [])
        self.assertEqual(lesson.chunk_text("  \n\t ", 3), [])
        self.assertEqual(lesson.chunk_text("one two", 5, overlap=1), [{"text": "one two", "start": 0, "end": 2}])
        self.assertEqual(len(lesson.chunk_text(words(4), 4)), 1)

    def test_whitespace_is_normalized(self):
        self.assertEqual(lesson.chunk_text("a   b\n\nc\td", 10)[0]["text"], "a b c d")

    def test_every_word_is_covered(self):
        for n, size, overlap in [(37, 5, 0), (37, 5, 4), (100, 7, 3), (1, 1, 0)]:
            covered = set()
            for c in lesson.chunk_text(words(n), size, overlap):
                covered.update(range(c["start"], c["end"]))
            self.assertEqual(len(covered), n, (n, size, overlap))

    def test_invalid_options(self):
        for size, overlap in [(0, 0), (2.5, 0), (4, 4), (4, -1), (True, 0)]:
            with self.assertRaises(ValueError, msg=(size, overlap)):
                lesson.chunk_text("a b c", size, overlap)


if __name__ == "__main__":
    unittest.main()
