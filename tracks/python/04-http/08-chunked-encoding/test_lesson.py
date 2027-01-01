import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

CHUNKED = [("Transfer-Encoding", "chunked")]


def length(n):
    return [("Content-Length", str(n))]


def run(headers, pieces, **options):
    """Feeds the pieces in order and returns (decoder, body, done, rest)."""
    decoder = lesson.create_body_decoder(headers, **options)
    body = b""
    rest = b""
    done = decoder.done
    for piece in pieces:
        if isinstance(piece, str):
            piece = piece.encode("latin-1")
        data, done, leftover = decoder.write(piece)
        body += data
        if done:
            rest += leftover
        else:
            assert leftover == b"", "rest must be empty until done"
    return decoder, body, done, rest


def whole(headers, msg, **options):
    return run(headers, [msg], **options)


def pieces_of(s):
    return [s[i:i + 1] for i in range(len(s))]


class FramingTest(unittest.TestCase):
    def code(self, fn):
        with self.assertRaises(lesson.FramingError) as ctx:
            fn()
        return ctx.exception.code

    def fails(self, headers, msg, **options):
        return self.code(lambda: whole(headers, msg, **options))

    def header_code(self, headers, **options):
        return self.code(lambda: lesson.create_body_decoder(headers, **options))

    # ---- no body and Content-Length

    def test_no_framing_headers(self):
        d = lesson.create_body_decoder([("Host", "example.com")])
        self.assertTrue(d.done)
        data, done, rest = d.write(b"GET /next HTTP/1.1\r\n")
        self.assertEqual((data, done, rest), (b"", True, b"GET /next HTTP/1.1\r\n"))
        d.end()

    def test_content_length_exact_and_rest(self):
        _, body, done, rest = whole(length(5), b"helloGET /")
        self.assertEqual((body, done, rest), (b"hello", True, b"GET /"))

    def test_content_length_byte_by_byte(self):
        _, body, done, rest = run(length(11), pieces_of(b"hello world!"))
        self.assertEqual((body, done, rest), (b"hello world", True, b"!"))

    def test_content_length_zero_is_done(self):
        d = lesson.create_body_decoder(length(0))
        self.assertTrue(d.done)
        self.assertEqual(d.write(b"abc"), (b"", True, b"abc"))

    def test_content_length_progress_and_case(self):
        d = lesson.create_body_decoder([("content-LENGTH", "4")])
        self.assertFalse(d.done)
        self.assertFalse(d.write(b"ab")[1])
        self.assertFalse(d.done)
        data, done, _ = d.write(b"cd")
        self.assertEqual((data, done), (b"cd", True))
        self.assertTrue(d.done)

    def test_content_length_empty_write_and_bytearray(self):
        d = lesson.create_body_decoder(length(3))
        self.assertFalse(d.write(b"")[1])
        data, done, _ = d.write(bytearray(b"abc"))
        self.assertEqual((data, done), (b"abc", True))

    def test_content_length_identical_duplicates_accepted(self):
        self.assertEqual(whole([("Content-Length", "3"), ("Content-Length", "3")], b"abc")[1], b"abc")
        self.assertEqual(whole([("Content-Length", "3, 3")], b"abc")[1], b"abc")
        self.assertEqual(whole([("Content-Length", " 03\t")], b"abcd")[1], b"abc")

    def test_content_length_conflicts(self):
        self.assertEqual(self.header_code([("Content-Length", "3"), ("Content-Length", "4")]), "conflicting_content_length")
        self.assertEqual(self.header_code([("Content-Length", "3, 4")]), "conflicting_content_length")
        self.assertEqual(self.header_code([("Content-Length", "3"), ("content-length", "03")]), "conflicting_content_length")

    def test_content_length_invalid(self):
        for v in ["", "abc", "-1", "+5", "5 5", "0x10", "1e3", "1.5", "5,", ",5", "99999999999999999999", "\u0665", "\u00b2"]:
            with self.subTest(v=v):
                self.assertEqual(self.header_code([("Content-Length", v)]), "invalid_content_length")

    def test_content_length_limit(self):
        self.assertEqual(self.header_code(length(11), max_body_size=10), "body_too_large")
        self.assertEqual(whole(length(10), b"0123456789", max_body_size=10)[1], b"0123456789")
        self.assertEqual(self.header_code(length(1048577)), "body_too_large")

    # ---- framing conflicts

    def test_both_headers_rejected(self):
        for headers in [
            [("Transfer-Encoding", "chunked"), ("Content-Length", "5")],
            [("content-length", "5"), ("TRANSFER-ENCODING", "chunked")],
            [("Transfer-Encoding", "chunked"), ("Content-Length", "abc")],
            [("Transfer-Encoding", "gzip"), ("Content-Length", "5")],
        ]:
            with self.subTest(headers=headers):
                self.assertEqual(self.header_code(headers), "conflicting_framing")

    def test_unsupported_transfer_encoding(self):
        for v in ["gzip", "gzip, chunked", "chunked, gzip", "chunked, chunked", "identity", "", "xchunked", "chunked;q=1"]:
            with self.subTest(v=v):
                self.assertEqual(self.header_code([("Transfer-Encoding", v)]), "unsupported_transfer_encoding")
        self.assertEqual(self.header_code([("Transfer-Encoding", "chunked"), ("Transfer-Encoding", "chunked")]), "unsupported_transfer_encoding")
        self.assertEqual(self.header_code([("Transfer-Encoding", "gzip"), ("Transfer-Encoding", "chunked")]), "unsupported_transfer_encoding")

    def test_chunked_header_case_and_spaces(self):
        self.assertEqual(whole([("transfer-encoding", " Chunked ")], b"1\r\na\r\n0\r\n\r\n")[1], b"a")

    # ---- chunked decoding

    def test_single_and_multiple_chunks(self):
        _, body, done, rest = whole(CHUNKED, b"5\r\nhello\r\n6\r\n world\r\n0\r\n\r\n")
        self.assertEqual((body, done, rest), (b"hello world", True, b""))

    def test_empty_body(self):
        _, body, done, _ = whole(CHUNKED, b"0\r\n\r\n")
        self.assertEqual((body, done), (b"", True))

    def test_hex_sizes(self):
        data = b"0123456789abcdefghij"
        self.assertEqual(whole(CHUNKED, b"a\r\n" + data[:10] + b"\r\nA\r\n" + data[10:] + b"\r\n0\r\n\r\n")[1], data)
        self.assertEqual(whole(CHUNKED, b"0000014\r\n" + data + b"\r\n0\r\n\r\n")[1], data)
        big = b"x" * 255
        self.assertEqual(whole(CHUNKED, b"fF\r\n" + big + b"\r\n0\r\n\r\n")[1], big)
        self.assertEqual(whole(CHUNKED, b"Ff\r\n" + big + b"\r\n000\r\n\r\n")[1], big)

    def test_extensions_ignored(self):
        msg = b'5;name=value\r\nhello\r\n3 ;a="b;c"\r\nabc\r\n2\t;x\r\nde\r\n0;last=1\r\n\r\n'
        _, body, done, _ = whole(CHUNKED, msg)
        self.assertEqual((body, done), (b"helloabcde", True))

    def test_data_may_contain_crlf(self):
        self.assertEqual(whole(CHUNKED, b"6\r\na\r\nb\r\n\r\n0\r\n\r\n")[1], b"a\r\nb\r\n")

    def test_binary_data(self):
        data = bytes(range(256))
        d = lesson.create_body_decoder(CHUNKED)
        out, done, _ = d.write(b"100\r\n" + data + b"\r\n0\r\n\r\n")
        self.assertEqual((out, done), (data, True))

    def test_trailers(self):
        d, body, done, _ = whole(CHUNKED, b"3\r\nabc\r\n0\r\nExpires: never\r\nX-Sum:\t  42 \t\r\nEmpty:\r\n\r\n")
        self.assertEqual((body, done), (b"abc", True))
        self.assertEqual(d.trailers, [("expires", "never"), ("x-sum", "42"), ("empty", "")])

    def test_rest_after_final_line(self):
        nxt = b"GET /admin HTTP/1.1\r\nHost: x\r\n\r\n"
        _, body, _, rest = whole(CHUNKED, b"3\r\nabc\r\n0\r\n\r\n" + nxt)
        self.assertEqual((body, rest), (b"abc", nxt))
        d, _, _, rest = whole(CHUNKED, b"0\r\nA: b\r\n\r\n" + nxt)
        self.assertEqual(rest, nxt)
        self.assertEqual(d.trailers, [("a", "b")])

    def test_hidden_request_stays_body(self):
        hidden = b"GET /admin HTTP/1.1\r\n\r\n"
        _, body, _, rest = whole(CHUNKED, b"%x\r\n" % len(hidden) + hidden + b"\r\n0\r\n\r\n")
        self.assertEqual((body, rest), (hidden, b""))

    def test_same_result_for_every_split(self):
        msg = b"5;e=1\r\nhello\r\nA\r\n0123456789\r\n0\r\nT-One: 1\r\nT-Two: 2\r\n\r\nNEXT"
        d0, body0, _, rest0 = whole(CHUNKED, msg)
        self.assertEqual((body0, rest0), (b"hello0123456789", b"NEXT"))
        for i in range(len(msg) + 1):
            with self.subTest(split=i):
                d, body, done, rest = run(CHUNKED, [msg[:i], msg[i:]])
                self.assertEqual((body, done, rest, d.trailers), (body0, True, rest0, d0.trailers))
        d, body, done, rest = run(CHUNKED, pieces_of(msg))
        self.assertEqual((body, done, rest, d.trailers), (body0, True, rest0, d0.trailers))

    def test_done_only_after_final_empty_line(self):
        d = lesson.create_body_decoder(CHUNKED)
        for part in [b"3\r\nabc\r\n", b"0\r\n", b"X: y\r\n", b"\r"]:
            with self.subTest(part=part):
                self.assertFalse(d.write(part)[1])
                self.assertFalse(d.done)
        self.assertTrue(d.write(b"\n")[1])
        self.assertTrue(d.done)

    # ---- chunked errors

    def test_invalid_chunk_sizes(self):
        bad = ["\r\n", "g\r\n", "x5\r\n", "-1\r\n", "+5\r\n", "0x5\r\n", " 5\r\n", "5 \r\n", "5x\r\n", ";ext\r\n",
               "1234567890123456\r\n", "0000000000000005\r\n"]
        for line in bad:
            with self.subTest(line=line):
                self.assertEqual(self.fails(CHUNKED, line + "hello\r\n0\r\n\r\n"), "invalid_chunk_size")

    def test_bare_lf_and_stray_cr_in_size_line(self):
        self.assertEqual(self.fails(CHUNKED, "5\nhello\r\n0\r\n\r\n"), "invalid_chunk_size")
        self.assertEqual(self.fails(CHUNKED, "5;a\rb\r\nhello\r\n0\r\n\r\n"), "invalid_chunk_size")
        self.assertEqual(self.fails(CHUNKED, "5\r\r\nhello\r\n0\r\n\r\n"), "invalid_chunk_size")

    def test_missing_crlf_after_data(self):
        self.assertEqual(self.fails(CHUNKED, "5\r\nhelloXX0\r\n\r\n"), "missing_chunk_crlf")
        self.assertEqual(self.fails(CHUNKED, "5\r\nhello\n0\r\n\r\n"), "missing_chunk_crlf")
        self.assertEqual(self.fails(CHUNKED, "5\r\nhello\rX0\r\n\r\n"), "missing_chunk_crlf")
        self.assertEqual(self.fails(CHUNKED, "3\r\nhello\r\n0\r\n\r\n"), "missing_chunk_crlf")

    def test_error_as_soon_as_bad_byte_arrives(self):
        d = lesson.create_body_decoder(CHUNKED)
        d.write(b"5\r\nhello")
        self.assertEqual(self.code(lambda: d.write(b"X")), "missing_chunk_crlf")

    def test_end_detects_incomplete_bodies(self):
        d = lesson.create_body_decoder(CHUNKED)
        d.write(b"5\r\nhello\r\n")
        self.assertEqual(self.code(d.end), "incomplete_body")
        e = lesson.create_body_decoder(CHUNKED)
        e.write(b"0\r\nX: y\r\n")
        self.assertEqual(self.code(e.end), "incomplete_body")
        c = lesson.create_body_decoder(length(5))
        c.write(b"abc")
        self.assertEqual(self.code(c.end), "incomplete_body")
        c.write(b"de")
        c.end()
        f = lesson.create_body_decoder(CHUNKED)
        f.write(b"0\r\n\r\n")
        f.end()

    def test_body_size_limit(self):
        d = lesson.create_body_decoder(CHUNKED, max_body_size=10)
        self.assertEqual(d.write(b"6\r\nabcdef\r\n")[0], b"abcdef")
        # Only the size line has arrived: no data needed to reject it.
        self.assertEqual(self.code(lambda: d.write(b"5\r\n")), "body_too_large")
        self.assertEqual(self.code(lambda: run(CHUNKED, ["B\r\n"], max_body_size=10)), "body_too_large")
        self.assertEqual(whole(CHUNKED, b"A\r\n0123456789\r\n0\r\n\r\n", max_body_size=10)[1], b"0123456789")
        self.assertEqual(whole(CHUNKED, b"6\r\nabcdef\r\n4\r\nghij\r\n0\r\n\r\n", max_body_size=10)[1], b"abcdefghij")
        self.assertEqual(self.fails(CHUNKED, "6\r\nabcdef\r\n5\r\nghijk\r\n0\r\n\r\n", max_body_size=10), "body_too_large")

    def test_huge_declared_size(self):
        self.assertEqual(self.fails(CHUNKED, "ffffffffff\r\n"), "body_too_large")
        self.assertEqual(self.fails(CHUNKED, "7fffffffffffffff\r\n"), "invalid_chunk_size")

    def test_line_length_limit(self):
        self.assertEqual(self.fails(CHUNKED, "5;" + "a" * 200, max_line_length=64), "line_too_long")
        self.assertEqual(self.fails(CHUNKED, "0" * 100, max_line_length=64), "line_too_long")
        self.assertEqual(self.fails(CHUNKED, "0\r\nX: " + "a" * 200, max_line_length=64), "line_too_long")
        _, body, _, _ = whole(CHUNKED, "5;" + "a" * 40 + "\r\nhhhhh\r\n0\r\n\r\n", max_line_length=64)
        self.assertEqual(body, b"hhhhh")
        _, body, _, _ = whole(CHUNKED, "100\r\n" + "d" * 256 + "\r\n0\r\n\r\n", max_line_length=16)
        self.assertEqual(len(body), 256)

    def test_default_line_limit(self):
        self.assertEqual(self.fails(CHUNKED, "5;" + "a" * 1100), "line_too_long")

    def test_invalid_trailers(self):
        cases = ["no colon\r\n", " folded: x\r\n", "\tfolded: x\r\n", "bad name: x\r\n", ": empty name\r\n",
                 "Content-Length: 5\r\n", "content-length: 5\r\n", "Transfer-Encoding: chunked\r\n", "A: b\n"]
        for line in cases:
            with self.subTest(line=line):
                self.assertEqual(self.fails(CHUNKED, "0\r\n" + line + "\r\n"), "invalid_trailer")

    def test_trailer_size_limit(self):
        self.assertEqual(self.fails(CHUNKED, "0\r\n" + "X-A: 1\r\n" * 20 + "\r\n", max_trailer_bytes=64), "trailers_too_large")
        self.assertTrue(whole(CHUNKED, "0\r\nA: b\r\n\r\n", max_trailer_bytes=8)[2])
        self.assertEqual(self.fails(CHUNKED, "0\r\nA: b\r\n\r\n", max_trailer_bytes=7), "trailers_too_large")
        self.assertTrue(whole(CHUNKED, "0;some=extension\r\n\r\n", max_trailer_bytes=2)[2])

    def test_failed_decoder_stays_failed(self):
        d = lesson.create_body_decoder(CHUNKED)
        self.assertEqual(self.code(lambda: d.write(b"zz\r\n")), "invalid_chunk_size")
        self.assertEqual(self.code(lambda: d.write(b"0\r\n\r\n")), "invalid_chunk_size")
        self.assertFalse(d.done)

    def test_write_after_done_passes_through(self):
        d = lesson.create_body_decoder(CHUNKED)
        d.write(b"0\r\n\r\n")
        self.assertEqual(d.write(b"5\r\nhello"), (b"", True, b"5\r\nhello"))
        c = lesson.create_body_decoder(length(1))
        c.write(b"x")
        self.assertEqual(c.write(b"yz"), (b"", True, b"yz"))

    def test_trailers_is_a_copy(self):
        d = lesson.create_body_decoder(CHUNKED)
        d.write(b"0\r\nA: b\r\n\r\n")
        d.trailers.append(("evil", "x"))
        self.assertEqual(d.trailers, [("a", "b")])

    def test_decoders_are_independent(self):
        a = lesson.create_body_decoder(CHUNKED)
        c = lesson.create_body_decoder(length(3))
        a.write(b"3\r\nab")
        self.assertEqual(c.write(b"xyz")[0], b"xyz")
        self.assertEqual(a.write(b"c\r\n0\r\n\r\n")[0], b"c")


if __name__ == "__main__":
    unittest.main()
