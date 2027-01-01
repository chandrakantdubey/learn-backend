import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

GET = b"GET /users?role=admin&x=1&x=2 HTTP/1.1\r\nHost: example.com\r\nX-Tag: a\r\nx-tag: b\r\n\r\n"
POST = b"POST /u HTTP/1.1\r\nContent-Length: 5\r\n\r\nhello"


class ParserTest(unittest.TestCase):
    def test_get_request(self):
        r = lesson.parse_request(GET)
        self.assertEqual((r["method"], r["target"], r["path"], r["version"]), ("GET", "/users?role=admin&x=1&x=2", "/users", "HTTP/1.1"))
        self.assertEqual(r["query"], {"role": "admin", "x": "1"})
        self.assertEqual(r["headers"], {"host": "example.com", "x-tag": "a, b"})
        self.assertEqual((r["body"], r["consumed"]), (b"", len(GET)))

    def test_body_by_content_length(self):
        r = lesson.parse_request(POST)
        self.assertEqual((r["body"], r["consumed"]), (b"hello", len(POST)))

    def test_incomplete_data_returns_none_at_every_cut(self):
        for cut in range(len(POST)):
            self.assertIsNone(lesson.parse_request(POST[:cut]), cut)
        self.assertIsNotNone(lesson.parse_request(POST))

    def test_pipelined_requests_use_consumed(self):
        data = POST + GET
        first = lesson.parse_request(data)
        second = lesson.parse_request(data[first["consumed"]:])
        self.assertEqual(first["method"], "POST")
        self.assertEqual(second["method"], "GET")

    def test_extra_bytes_are_not_part_of_the_body(self):
        r = lesson.parse_request(POST + b"EXTRA")
        self.assertEqual(r["body"], b"hello")

    def test_malformed_requests_raise(self):
        bad = [
            b"GET /\r\n\r\n",
            b"get / HTTP/1.1\r\n\r\n",
            b"GET / HTTP/2\r\n\r\n",
            b"GET / HTTP/1.1\r\nNoColon\r\n\r\n",
            b"POST / HTTP/1.1\r\nContent-Length: abc\r\n\r\n",
            b"POST / HTTP/1.1\r\nContent-Length: -1\r\n\r\n",
        ]
        for raw in bad:
            with self.assertRaises(lesson.HttpParseError, msg=raw):
                lesson.parse_request(raw)

    def test_query_blank_and_missing(self):
        r = lesson.parse_request(b"GET /p?a=&b HTTP/1.0\r\n\r\n")
        self.assertEqual(r["query"], {"a": "", "b": ""})
        self.assertEqual(lesson.parse_request(b"GET /p HTTP/1.0\r\n\r\n")["query"], {})


if __name__ == "__main__":
    unittest.main()
