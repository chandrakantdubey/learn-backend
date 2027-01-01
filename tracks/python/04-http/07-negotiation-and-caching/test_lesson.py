import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

class ConditionalTest(unittest.TestCase):
    def test_etag_format(self):
        tag = lesson.make_etag(b"hello")
        self.assertEqual(tag, '"2cf24dba5fb0a30e"')
        self.assertNotEqual(tag, lesson.make_etag(b"hello!"))

    def test_http_date(self):
        self.assertEqual(lesson.format_http_date(784111777), "Sun, 06 Nov 1994 08:49:37 GMT")

    def test_if_none_match(self):
        tag = '"abc"'
        s = lambda h: lesson.conditional_status(h, tag, 0)
        self.assertEqual(s({"if-none-match": '"abc"'}), 304)
        self.assertEqual(s({"if-none-match": '"x", "abc"'}), 304)
        self.assertEqual(s({"if-none-match": 'W/"abc"'}), 304)
        self.assertEqual(s({"if-none-match": "*"}), 304)
        self.assertEqual(s({"if-none-match": '"other"'}), 200)

    def test_weak_server_tag_matches_strong_client_tag(self):
        self.assertEqual(lesson.conditional_status({"if-none-match": '"abc"'}, 'W/"abc"', 0), 304)

    def test_if_modified_since(self):
        date = lesson.format_http_date(1000)
        s = lambda lm: lesson.conditional_status({"if-modified-since": date}, '"a"', lm)
        self.assertEqual(s(1000), 304)
        self.assertEqual(s(999), 304)
        self.assertEqual(s(1001), 200)

    def test_if_none_match_wins_over_if_modified_since(self):
        headers = {"if-none-match": '"nope"', "if-modified-since": lesson.format_http_date(5000)}
        self.assertEqual(lesson.conditional_status(headers, '"abc"', 10), 200)

    def test_bad_date_and_no_headers(self):
        self.assertEqual(lesson.conditional_status({"if-modified-since": "yesterday-ish"}, '"a"', 0), 200)
        self.assertEqual(lesson.conditional_status({}, '"a"', 0), 200)


if __name__ == "__main__":
    unittest.main()
