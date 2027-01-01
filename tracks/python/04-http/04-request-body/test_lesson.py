import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

import io


class CountingStream(io.BytesIO):
    def __init__(self, data):
        super().__init__(data)
        self.requested = []

    def read(self, n=-1):
        self.requested.append(n)
        return super().read(n)


JSON = {"content-type": "application/json"}


class BodyTest(unittest.TestCase):
    def code(self, headers, data, limit=100):
        with self.assertRaises(lesson.HttpError) as ctx:
            lesson.read_json_body(headers, CountingStream(data), limit)
        return ctx.exception.status, ctx.exception.code

    def test_valid_body(self):
        body = b'{"a": [1, "\xc3\xa9"]}'
        self.assertEqual(lesson.read_json_body({**JSON, "content-length": str(len(body))}, CountingStream(body)), {"a": [1, "é"]})
        self.assertEqual(lesson.read_json_body({"content-type": "Application/JSON; charset=utf-8"}, CountingStream(b"[1]")), [1])

    def test_media_type(self):
        for headers in ({}, {"content-type": "text/plain"}, {"content-type": "application/jsonp"}, {"content-type": "multipart/form-data"}):
            self.assertEqual(self.code(headers, b"{}"), (415, "unsupported_media_type"), headers)

    def test_declared_length_over_limit_is_rejected_without_reading(self):
        stream = CountingStream(b"x" * 500)
        with self.assertRaises(lesson.HttpError) as ctx:
            lesson.read_json_body({**JSON, "content-length": "500"}, stream, limit=100)
        self.assertEqual((ctx.exception.status, ctx.exception.code), (413, "payload_too_large"))
        self.assertEqual(stream.requested, [])

    def test_streamed_body_over_limit(self):
        stream = CountingStream(b"[" + b"1," * 200 + b"1]")
        with self.assertRaises(lesson.HttpError) as ctx:
            lesson.read_json_body(JSON, stream, limit=100)
        self.assertEqual(ctx.exception.code, "payload_too_large")
        self.assertTrue(all(0 <= n <= 101 for n in stream.requested), stream.requested)

    def test_exactly_at_the_limit_is_fine(self):
        body = b'"' + b"x" * 98 + b'"'
        self.assertEqual(len(body), 100)
        self.assertEqual(lesson.read_json_body(JSON, CountingStream(body), 100), "x" * 98)

    def test_invalid_content_length(self):
        for value in ("abc", "-1", "1.5", ""):
            self.assertEqual(self.code({**JSON, "content-length": value}, b"{}"), (400, "invalid_content_length"), value)

    def test_empty_and_invalid(self):
        self.assertEqual(self.code(JSON, b""), (400, "empty_body"))
        self.assertEqual(self.code({**JSON, "content-length": "0"}, b""), (400, "empty_body"))
        self.assertEqual(self.code(JSON, b"  \n "), (400, "empty_body"))
        self.assertEqual(self.code(JSON, b"{nope"), (400, "invalid_json"))
        self.assertEqual(self.code(JSON, b'"\xff"'), (400, "invalid_json"))

    def test_reads_only_the_declared_length(self):
        stream = CountingStream(b'{"a":1}TRAILING')
        self.assertEqual(lesson.read_json_body({**JSON, "content-length": "7"}, stream), {"a": 1})
        self.assertEqual(stream.requested, [7])


if __name__ == "__main__":
    unittest.main()
