import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

class SplitterTest(unittest.TestCase):
    def test_lines_across_chunks(self):
        s = lesson.LineSplitter()
        self.assertEqual(s.feed(b"hel"), [])
        self.assertEqual(s.feed(b"lo\nwor"), ["hello"])
        self.assertEqual(s.feed(b"ld\n\nlast"), ["world", ""])
        self.assertEqual(s.flush(), "last")
        self.assertIsNone(s.flush())

    def test_crlf(self):
        s = lesson.LineSplitter()
        self.assertEqual(s.feed(b"a\r\nb\r\n\r\n"), ["a", "b", ""])

    def test_lone_cr_in_the_middle_is_kept(self):
        self.assertEqual(lesson.LineSplitter().feed(b"a\rb\n"), ["a\rb"])

    def test_multibyte_character_split_across_chunks(self):
        data = "héllo wörld ✓\n".encode()
        s = lesson.LineSplitter()
        out = []
        for i in range(len(data)):
            out += s.feed(data[i : i + 1])
        self.assertEqual(out, ["héllo wörld ✓"])

    def test_invalid_utf8_is_replaced_not_fatal(self):
        self.assertEqual(lesson.LineSplitter().feed(b"a\xffb\n"), ["a\ufffdb"])

    def test_unfinished_line_over_the_limit_raises(self):
        s = lesson.LineSplitter(max_length=5)
        self.assertEqual(s.feed(b"12345"), [])
        with self.assertRaises(lesson.LineTooLong):
            s.feed(b"6")

    def test_limit_applies_to_the_unfinished_line_only(self):
        s = lesson.LineSplitter(max_length=5)
        self.assertEqual(s.feed(b"123456789\n"), ["123456789"])


if __name__ == "__main__":
    unittest.main()
