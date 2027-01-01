import os
import random
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

F = 0xFFFD


def hx(s):
    return bytes(int(h, 16) for h in s.split())


# (name, bytes, expected code points, offset of the first error or -1)
VECTORS = [
    ("empty", "", [], -1),
    ("ascii", "48 69", [0x48, 0x69], -1),
    ("nul and DEL", "00 7f", [0, 0x7F], -1),
    ("two bytes", "c2 a2", [0xA2], -1),
    ("three bytes", "e2 82 ac", [0x20AC], -1),
    ("four bytes", "f0 9f 98 80", [0x1F600], -1),
    ("U+FEFF is kept", "ef bb bf 41", [0xFEFF, 0x41], -1),
    ("largest scalar", "f4 8f bf bf", [0x10FFFF], -1),
    ("U+D7FF and U+E000", "ed 9f bf ee 80 80", [0xD7FF, 0xE000], -1),
    ("lone continuation", "80", [F], 0),
    ("continuation after ascii", "61 bf 62", [0x61, F, 0x62], 1),
    ("0xC0 is never valid", "c0 80", [F, F], 0),
    ("0xC1 is never valid", "c1 bf", [F, F], 0),
    ("overlong 3 bytes", "e0 80 80", [F, F, F], 0),
    ("overlong 3 bytes, second byte 0x9f", "e0 9f bf", [F, F, F], 0),
    ("overlong 4 bytes", "f0 80 80 80", [F, F, F, F], 0),
    ("overlong 4 bytes, second byte 0x8f", "f0 8f bf bf", [F, F, F, F], 0),
    ("surrogate U+D800", "ed a0 80", [F, F, F], 0),
    ("surrogate U+DFFF", "ed bf bf", [F, F, F], 0),
    ("above U+10FFFF, F4 90", "f4 90 80 80", [F, F, F, F], 0),
    ("0xF5 is never valid", "f5 80 80 80", [F, F, F, F], 0),
    ("0xF8", "f8 88 80 80 80", [F, F, F, F, F], 0),
    ("0xFF", "61 ff 62", [0x61, F, 0x62], 1),
    ("truncated 2-byte at end", "41 c3", [0x41, F], 1),
    ("truncated 3-byte at end keeps one error", "41 e2 82", [0x41, F], 1),
    ("truncated 4-byte at end keeps one error", "f0 9f 98", [F], 0),
    ("truncated 3-byte before ascii", "e2 82 41", [F, 0x41], 0),
    ("truncated 3-byte before a lead byte", "e2 82 c3 a9", [F, 0xE9], 0),
    ("truncated then bad continuation", "e2 28 a1", [F, 0x28, F], 0),
    ("E0 A0 is the smallest 3-byte", "e0 a0 80", [0x800], -1),
    ("F0 90 is the smallest 4-byte", "f0 90 80 80", [0x10000], -1),
    ("valid after an error", "ff e2 82 ac", [F, 0x20AC], 0),
]


def decode_chunks(chunks):
    d = lesson.Utf8Decoder()
    out = []
    for c in chunks:
        out += d.write(c)
    return out + d.end()


class DecoderTest(unittest.TestCase):
    def test_vectors_with_replacement(self):
        for name, b, expected, _ in VECTORS:
            with self.subTest(name):
                self.assertEqual(lesson.decode_code_points(hx(b)), expected)

    def test_fatal_mode_reports_the_offset(self):
        for name, b, expected, offset in VECTORS:
            with self.subTest(name):
                if offset < 0:
                    self.assertEqual(lesson.decode_code_points(hx(b), "strict"), expected)
                else:
                    with self.assertRaises(lesson.DecodeError) as cm:
                        lesson.decode_code_points(hx(b), "strict")
                    self.assertEqual(cm.exception.offset, offset)
                    self.assertIsInstance(cm.exception, ValueError)

    def test_unknown_errors_mode(self):
        with self.assertRaises(ValueError):
            lesson.Utf8Decoder("ignore")
        with self.assertRaises(ValueError):
            lesson.decode_code_points(b"a", "ignore")

    def test_fatal_offsets_count_bytes_across_chunks(self):
        d = lesson.Utf8Decoder("strict")
        self.assertEqual(d.write(hx("41 42 e2")), [0x41, 0x42])
        with self.assertRaises(lesson.DecodeError) as cm:
            d.write(hx("82 41"))
        self.assertEqual(cm.exception.offset, 2)

    def test_fatal_end_reports_truncated_sequence(self):
        d = lesson.Utf8Decoder("strict")
        d.write(hx("41 42 43 f0 9f"))
        with self.assertRaises(lesson.DecodeError) as cm:
            d.end()
        self.assertEqual(cm.exception.offset, 3)

    def test_reusable_after_error_and_end(self):
        d = lesson.Utf8Decoder("strict")
        with self.assertRaises(lesson.DecodeError):
            d.write(hx("ff"))
        self.assertEqual(d.write(hx("41")), [0x41])
        with self.assertRaises(lesson.DecodeError) as cm:
            d.write(hx("c3 41"))
        self.assertEqual(cm.exception.offset, 1)

        r = lesson.Utf8Decoder()
        self.assertEqual(r.write(hx("e2 82")), [])
        self.assertEqual(r.end(), [F])
        self.assertEqual(r.end(), [])
        self.assertEqual(r.write(hx("ac")), [F])
        self.assertEqual(r.end(), [])

    def test_code_points_are_emitted_as_soon_as_complete(self):
        d = lesson.Utf8Decoder()
        self.assertEqual(d.write(hx("f0")), [])
        self.assertEqual(d.write(hx("9f")), [])
        self.assertEqual(d.write(hx("98")), [])
        self.assertEqual(d.write(hx("80 41")), [0x1F600, 0x41])
        self.assertEqual(d.write(hx("e2 82")), [])
        self.assertEqual(d.write(hx("ac")), [0x20AC])
        self.assertEqual(d.end(), [])
        self.assertEqual(d.write(b""), [])

    def test_invalid_byte_ends_pending_sequence_and_is_read_again(self):
        d = lesson.Utf8Decoder()
        self.assertEqual(d.write(hx("e2 82")), [])
        self.assertEqual(d.write(hx("c3")), [F])
        self.assertEqual(d.write(hx("a9")), [0xE9])

    def test_every_split_of_every_vector(self):
        for name, b, expected, _ in VECTORS:
            data = hx(b)
            for i in range(len(data) + 1):
                for j in range(i, len(data) + 1):
                    with self.subTest(name, i=i, j=j):
                        self.assertEqual(decode_chunks([data[:i], data[i:j], data[j:]]), expected)

    def test_write_accepts_bytearray_and_memoryview(self):
        d = lesson.Utf8Decoder()
        self.assertEqual(d.write(bytearray(hx("e2 82"))), [])
        self.assertEqual(d.write(memoryview(hx("ac"))), [0x20AC])


class EncoderTest(unittest.TestCase):
    def test_lengths(self):
        self.assertEqual(lesson.encode([]), b"")
        self.assertEqual(lesson.encode([0x24]), b"\x24")
        self.assertEqual(lesson.encode([0x7F, 0x80]), b"\x7f\xc2\x80")
        self.assertEqual(lesson.encode([0x7FF, 0x800]), b"\xdf\xbf\xe0\xa0\x80")
        self.assertEqual(lesson.encode([0xD7FF, 0xE000, 0xFFFF]), b"\xed\x9f\xbf\xee\x80\x80\xef\xbf\xbf")
        self.assertEqual(lesson.encode([0x10000, 0x10FFFF]), b"\xf0\x90\x80\x80\xf4\x8f\xbf\xbf")
        self.assertIsInstance(lesson.encode([0x41]), bytes)

    def test_rejects_non_scalar_values(self):
        for bad in (-1, 0xD800, 0xDBFF, 0xDC00, 0xDFFF, 0x110000, 0x7FFFFFFF, 1.5, "65", None):
            with self.subTest(bad=bad):
                with self.assertRaises(ValueError):
                    lesson.encode([0x41, bad])

    def test_matches_builtin_for_every_scalar_value(self):
        for cp in range(0x110000):
            if 0xD800 <= cp <= 0xDFFF:
                continue
            if cp >= 0x3000 and cp % 7:
                continue
            self.assertEqual(lesson.encode([cp]), chr(cp).encode("utf-8"), hex(cp))
        text = "a\u00e9\u20ac\U0001f600z"
        self.assertEqual(lesson.encode([ord(c) for c in text]), text.encode("utf-8"))


INTERESTING = [0x00, 0x41, 0x7F, 0x80, 0x8F, 0x90, 0x9F, 0xA0, 0xBF, 0xC0, 0xC1, 0xC2, 0xDF, 0xE0, 0xE1, 0xEC,
               0xED, 0xEE, 0xEF, 0xF0, 0xF1, 0xF3, 0xF4, 0xF5, 0xF8, 0xFF]


def random_bytes(rng):
    n = rng.randrange(12)
    return bytes(rng.choice(INTERESTING) if rng.random() < 0.8 else rng.randrange(256) for _ in range(n))


class AgainstBuiltinTest(unittest.TestCase):
    def test_random_hostile_input_whole_and_chunked(self):
        rng = random.Random(42)
        for _ in range(4000):
            data = random_bytes(rng)
            expected = data.decode("utf-8", "replace")
            got = "".join(map(chr, lesson.decode_code_points(data)))
            self.assertEqual(got, expected, data.hex(" "))

            try:
                strict = data.decode("utf-8")
            except UnicodeDecodeError:
                with self.assertRaises(lesson.DecodeError, msg=data.hex(" ")):
                    lesson.decode_code_points(data, "strict")
            else:
                self.assertEqual([ord(c) for c in strict], lesson.decode_code_points(data, "strict"))

            chunks, i = [], 0
            while i < len(data):
                size = rng.randint(1, 3)
                chunks.append(data[i:i + size])
                i += size
            self.assertEqual("".join(map(chr, decode_chunks(chunks))), expected, data.hex(" "))

    def test_round_trip_and_replacement_output_is_valid(self):
        text = "Hello, \u00e9\u4e16\u754c \U0001f600\U0010ffff"
        self.assertEqual(lesson.encode(lesson.decode_code_points(text.encode())), text.encode())
        rng = random.Random(7)
        for _ in range(500):
            fixed = lesson.encode(lesson.decode_code_points(random_bytes(rng)))
            fixed.decode("utf-8")


if __name__ == "__main__":
    unittest.main()
