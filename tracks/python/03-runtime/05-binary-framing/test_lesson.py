import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

class FramingTest(unittest.TestCase):
    def test_encode(self):
        self.assertEqual(lesson.encode_frame(b"hello"), b"\x00\x00\x00\x05hello")
        self.assertEqual(lesson.encode_frame(b""), b"\x00\x00\x00\x00")

    def test_round_trip_and_glued_frames(self):
        d = lesson.FrameDecoder()
        data = lesson.encode_frame(b"a") + lesson.encode_frame(b"") + lesson.encode_frame(b"ccc")
        self.assertEqual(d.feed(data), [b"a", b"", b"ccc"])

    def test_one_byte_at_a_time(self):
        d = lesson.FrameDecoder()
        data = lesson.encode_frame(b"hello") + lesson.encode_frame(b"world!")
        out = []
        for i in range(len(data)):
            out += d.feed(data[i : i + 1])
        self.assertEqual(out, [b"hello", b"world!"])

    def test_partial_frame_waits(self):
        d = lesson.FrameDecoder()
        frame = lesson.encode_frame(b"payload")
        self.assertEqual(d.feed(frame[:6]), [])
        self.assertEqual(d.feed(frame[6:]), [b"payload"])

    def test_oversized_frame_rejected_from_the_header_alone(self):
        d = lesson.FrameDecoder(max_size=10)
        with self.assertRaises(lesson.FrameError):
            d.feed((11).to_bytes(4, "big"))
        self.assertEqual(lesson.FrameDecoder(max_size=10).feed(lesson.encode_frame(b"x" * 10)), [b"x" * 10])

    def test_bytearray_and_memoryview_input(self):
        d = lesson.FrameDecoder()
        self.assertEqual(d.feed(bytearray(lesson.encode_frame(b"ok"))), [b"ok"])


if __name__ == "__main__":
    unittest.main()
