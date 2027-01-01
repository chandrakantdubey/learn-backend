import os
import socket
import sys
import time
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)


def wire_of(*payloads):
    return b"".join(len(p).to_bytes(4, "big") + p for p in payloads)


class EncodeTest(unittest.TestCase):
    def test_default_limit_is_one_mebibyte(self):
        self.assertEqual(lesson.DEFAULT_MAX_FRAME_SIZE, 1048576)

    def test_length_prefix_is_four_bytes_big_endian(self):
        self.assertEqual(lesson.encode_frame(b"hi"), b"\x00\x00\x00\x02hi")
        self.assertEqual(lesson.encode_frame(b""), b"\x00\x00\x00\x00")
        out = lesson.encode_frame(bytes(300), max_frame_size=1000)
        self.assertEqual(out[:4], b"\x00\x00\x01\x2c")
        self.assertEqual(len(out), 304)

    def test_returns_bytes_for_bytes_like_input(self):
        out = lesson.encode_frame(bytearray(b"\x01\x02\x03"))
        self.assertIs(type(out), bytes)
        self.assertEqual(out, b"\x00\x00\x00\x03\x01\x02\x03")

    def test_exactly_max_is_allowed_one_more_is_not(self):
        self.assertEqual(len(lesson.encode_frame(bytes(8), max_frame_size=8)), 12)
        with self.assertRaises(lesson.FrameTooLargeError):
            lesson.encode_frame(bytes(9), max_frame_size=8)

    def test_rejects_text(self):
        with self.assertRaises(TypeError):
            lesson.encode_frame("text")


class DecoderTest(unittest.TestCase):
    def test_one_frame(self):
        d = lesson.FrameDecoder()
        self.assertEqual(d.feed(wire_of(b"one")), [b"one"])
        self.assertEqual(d.pending, 0)

    def test_several_frames_in_one_chunk_including_empty(self):
        d = lesson.FrameDecoder()
        self.assertEqual(d.feed(wire_of(b"a", b"", b"ccc")), [b"a", b"", b"ccc"])

    def test_empty_list_until_a_frame_is_complete(self):
        d = lesson.FrameDecoder()
        wire = wire_of(b"hello")
        self.assertEqual(d.feed(wire[:2]), [])
        self.assertEqual(d.pending, 2)
        self.assertEqual(d.feed(wire[2:6]), [])
        self.assertEqual(d.pending, 6)
        self.assertEqual(d.feed(wire[6:]), [b"hello"])
        self.assertEqual(d.pending, 0)

    def test_every_split_point_gives_the_same_frames(self):
        payloads = [b"alpha", b"", bytes([7]) * 40, b"z"]
        wire = wire_of(*payloads)
        for cut in range(len(wire) + 1):
            d = lesson.FrameDecoder()
            got = d.feed(wire[:cut]) + d.feed(wire[cut:])
            self.assertEqual(got, payloads, f"split at {cut}")
            d.close()

    def test_one_byte_at_a_time(self):
        payloads = [b"one", b"two", b"", b"three"]
        d = lesson.FrameDecoder()
        got = []
        for byte in wire_of(*payloads):
            got += d.feed(bytes([byte]))
        self.assertEqual(got, payloads)
        self.assertEqual(d.pending, 0)

    def test_chunk_may_end_inside_the_next_header(self):
        d = lesson.FrameDecoder()
        wire = wire_of(b"ab", b"cd")
        self.assertEqual(d.feed(wire[:8]), [b"ab"])
        self.assertEqual(d.pending, 2)
        self.assertEqual(d.feed(wire[8:]), [b"cd"])

    def test_returned_frames_are_bytes_and_independent_of_the_input(self):
        d = lesson.FrameDecoder()
        chunk = bytearray(wire_of(b"stable"))
        (out,) = d.feed(chunk)
        chunk[:] = bytes(len(chunk))
        self.assertIs(type(out), bytes)
        self.assertEqual(out, b"stable")

    def test_oversized_length_is_rejected_when_the_header_is_complete(self):
        d = lesson.FrameDecoder(max_frame_size=16)
        self.assertEqual(d.feed(b"\x00\x00\x00"), [])
        with self.assertRaises(lesson.FrameTooLargeError):
            d.feed(b"\x11")

    def test_exactly_max_is_accepted(self):
        d = lesson.FrameDecoder(max_frame_size=16)
        self.assertEqual(d.feed(wire_of(bytes([1]) * 16)), [bytes([1]) * 16])

    def test_huge_claimed_length_is_rejected_without_buffering(self):
        d = lesson.FrameDecoder()
        with self.assertRaises(lesson.FrameTooLargeError):
            d.feed(b"\xff\xff\xff\xff")

    def test_frames_completed_before_the_bad_header_are_on_the_error(self):
        d = lesson.FrameDecoder(max_frame_size=16)
        with self.assertRaises(lesson.FrameTooLargeError) as ctx:
            d.feed(wire_of(b"ok") + b"\x00\x00\x01\x00")
        self.assertEqual(ctx.exception.frames, [b"ok"])

    def test_decoder_stays_failed(self):
        d = lesson.FrameDecoder(max_frame_size=4)
        with self.assertRaises(lesson.FrameTooLargeError):
            d.feed(b"\x00\x00\x00\x05")
        with self.assertRaises(lesson.FrameTooLargeError):
            d.feed(wire_of(b"ok"))
        with self.assertRaises(lesson.FrameTooLargeError):
            d.close()

    def test_close_passes_on_a_boundary_and_raises_inside_a_frame(self):
        d = lesson.FrameDecoder()
        d.feed(wire_of(b"done"))
        d.close()
        e = lesson.FrameDecoder()
        e.feed(wire_of(b"cut")[:5])
        with self.assertRaises(lesson.TruncatedFrameError):
            e.close()
        h = lesson.FrameDecoder()
        h.feed(b"\x00\x00")
        with self.assertRaises(lesson.TruncatedFrameError):
            h.close()


class TcpTest(unittest.TestCase):
    def setUp(self):
        self.servers = []
        self.socks = []

    def tearDown(self):
        for s in self.socks:
            s.close()
        for srv in self.servers:
            srv.close()

    def echo(self, **kw):
        srv = lesson.start_echo_server(**kw)
        self.servers.append(srv)
        return srv

    def raw(self, srv):
        s = socket.create_connection(("127.0.0.1", srv.port), timeout=3)
        self.socks.append(s)
        return s

    @staticmethod
    def read_until(sock, count):
        """Read `count` bytes, or fewer if the peer closes first."""
        data = b""
        while len(data) < count:
            chunk = sock.recv(4096)
            if not chunk:
                break
            data += chunk
        return data

    def test_port_is_chosen_by_the_os(self):
        srv = self.echo()
        self.assertIsInstance(srv.port, int)
        self.assertGreater(srv.port, 0)

    def test_send_frames_round_trip_in_order(self):
        srv = self.echo()
        payloads = [b"first", b"", bytes([9]) * 100_000, b"last"]
        self.assertEqual(lesson.send_frames(("127.0.0.1", srv.port), payloads), payloads)

    def test_send_frames_with_nothing_to_send(self):
        srv = self.echo()
        self.assertEqual(lesson.send_frames(("127.0.0.1", srv.port), []), [])

    def test_send_frames_rejects_oversized_payload_locally(self):
        srv = self.echo()
        with self.assertRaises(lesson.FrameTooLargeError):
            lesson.send_frames(("127.0.0.1", srv.port), [b"too long"], max_frame_size=4)

    def test_server_reassembles_a_frame_written_byte_by_byte(self):
        srv = self.echo()
        sock = self.raw(srv)
        wire = wire_of(b"dribble")
        for byte in wire:
            sock.sendall(bytes([byte]))
            time.sleep(0.001)
        self.assertEqual(self.read_until(sock, len(wire)), wire)

    def test_server_handles_coalesced_and_split_writes(self):
        srv = self.echo()
        sock = self.raw(srv)
        a, b, c = wire_of(b"aa"), wire_of(b"bbbb"), wire_of(b"c")
        wire = a + b + c
        sock.sendall(wire[: len(a) + len(b)])
        time.sleep(0.01)
        sock.sendall(wire[len(a) + len(b): -1])
        time.sleep(0.01)
        sock.sendall(wire[-1:])
        self.assertEqual(self.read_until(sock, len(wire)), wire)

    def test_several_connections_at_once(self):
        srv = self.echo()
        socks = [self.raw(srv) for _ in range(5)]
        for i, s in enumerate(socks):
            s.sendall(wire_of(b"client-%d" % i))
        for i, s in enumerate(socks):
            expected = wire_of(b"client-%d" % i)
            self.assertEqual(self.read_until(s, len(expected)), expected)

    def test_oversized_frame_closes_the_connection_but_not_the_server(self):
        srv = self.echo(max_frame_size=8)
        sock = self.raw(srv)
        sock.sendall(wire_of(b"ok") + b"\x00\x00\x00\x09")
        self.assertEqual(self.read_until(sock, 1000), wire_of(b"ok"))
        self.assertEqual(
            lesson.send_frames(("127.0.0.1", srv.port), [b"hi"], max_frame_size=8), [b"hi"]
        )

    def test_send_frames_raises_when_the_server_drops_the_connection(self):
        srv = self.echo(max_frame_size=8)
        with self.assertRaises(ConnectionError):
            lesson.send_frames(("127.0.0.1", srv.port), [b"this frame is over the server limit"], max_frame_size=64)

    def test_close_stops_the_server_and_drops_open_connections(self):
        srv = lesson.start_echo_server()
        sock = self.raw(srv)
        sock.sendall(wire_of(b"x"))
        self.assertEqual(self.read_until(sock, 5), wire_of(b"x"))
        srv.close()
        self.assertEqual(sock.recv(10), b"")
        with self.assertRaises(OSError):
            lesson.send_frames(("127.0.0.1", srv.port), [b"x"], timeout=1)


if __name__ == "__main__":
    unittest.main()
