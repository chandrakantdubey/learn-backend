import os
import socket
import struct
import sys
import threading
import time
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)
Deadline = lesson.Deadline
Reader = lesson.Reader
DeadlineError = lesson.DeadlineError
ClosedError = lesson.ClosedError
ResetError = lesson.ResetError
LineTooLongError = lesson.LineTooLongError

HOST = "127.0.0.1"


def within(seconds):
    return Deadline(seconds)


def expired():
    return Deadline(-1)


def later(seconds, fn):
    def guarded():
        try:
            fn()
        except OSError:
            pass  # the test already finished and closed the socket

    timer = threading.Timer(seconds, guarded)
    timer.daemon = True
    timer.start()
    return timer


def reset(conn):
    """Close with SO_LINGER 0 so the kernel sends RST instead of FIN."""
    conn.setsockopt(socket.SOL_SOCKET, socket.SO_LINGER, struct.pack("ii", 1, 0))
    conn.close()


class Base(unittest.TestCase):
    def setUp(self):
        self.sockets = []
        self.listener = socket.socket()
        self.listener.bind((HOST, 0))
        self.listener.listen(8)
        self.listener.settimeout(2)
        self.port = self.listener.getsockname()[1]
        self.sockets.append(self.listener)
        self.addCleanup(self.close_all)

    def close_all(self):
        for s in self.sockets:
            try:
                s.close()
            except OSError:
                pass

    def track(self, s):
        self.sockets.append(s)
        return s

    def pair(self):
        """A connected (client, reader, peer) triple; peer is the server side."""
        client = self.track(socket.create_connection((HOST, self.port), timeout=2))
        peer, _ = self.listener.accept()
        self.track(peer)
        return client, Reader(client), peer


class DeadlineTest(unittest.TestCase):
    def test_counts_down_on_the_injected_clock_and_never_goes_negative(self):
        t = [1000.0]
        d = Deadline(100, clock=lambda: t[0])
        self.assertEqual(d.at, 1100)
        self.assertEqual(d.remaining(), 100)
        self.assertFalse(d.expired())
        t[0] += 60
        self.assertEqual(d.remaining(), 40)
        t[0] += 40
        self.assertEqual(d.remaining(), 0)
        self.assertTrue(d.expired())
        t[0] += 500
        self.assertEqual(d.remaining(), 0)

    def test_child_never_outlives_its_parent(self):
        t = [0.0]
        parent = Deadline(100, clock=lambda: t[0])
        self.assertEqual(parent.child(30).remaining(), 30)
        self.assertEqual(parent.child(500).remaining(), 100)
        t[0] = 80
        self.assertEqual(parent.child(500).remaining(), 20)
        self.assertEqual(parent.child(10).remaining(), 10)
        t[0] = 200
        self.assertTrue(parent.child(10).expired())
        t[0] = 0
        child = parent.child(50)
        t[0] = 50
        self.assertTrue(child.expired())
        self.assertFalse(parent.expired())


class ReadTest(Base):
    def test_read_exactly_assembles_n_bytes_from_several_chunks(self):
        _, reader, peer = self.pair()
        peer.sendall(b"ab")
        later(0.01, lambda: peer.sendall(b"cde"))
        data = reader.read_exactly(5, within(1))
        self.assertIsInstance(data, bytes)
        self.assertEqual(data, b"abcde")

    def test_read_exactly_keeps_extra_bytes_for_the_next_read(self):
        _, reader, peer = self.pair()
        peer.sendall(b"hello world")
        self.assertEqual(reader.read_exactly(5, within(1)), b"hello")
        self.assertEqual(reader.read_exactly(6, within(1)), b" world")
        self.assertEqual(reader.read_exactly(0, within(1)), b"")

    def test_read_line_strips_lf_and_crlf_and_handles_several_lines_per_chunk(self):
        _, reader, peer = self.pair()
        peer.sendall(b"one\ntwo\r\nthr")
        self.assertEqual(reader.read_line(within(1)), "one")
        self.assertEqual(reader.read_line(within(1)), "two")
        later(0.01, lambda: peer.sendall(b"ee\n\n"))
        self.assertEqual(reader.read_line(within(1)), "three")
        self.assertEqual(reader.read_line(within(1)), "")

    def test_read_line_and_read_exactly_share_one_buffer(self):
        _, reader, peer = self.pair()
        peer.sendall(b"LEN 4\nabcdNEXT\n")
        self.assertEqual(reader.read_line(within(1)), "LEN 4")
        self.assertEqual(reader.read_exactly(4, within(1)), b"abcd")
        self.assertEqual(reader.read_line(within(1)), "NEXT")

    def test_read_line_rejects_a_line_longer_than_max_length(self):
        _, reader, peer = self.pair()
        peer.sendall(b"abcd\nabcde\n")
        self.assertEqual(reader.read_line(within(1), max_length=4), "abcd")
        with self.assertRaises(LineTooLongError):
            reader.read_line(within(1), max_length=4)

    def test_read_line_rejects_an_unterminated_flood_without_waiting(self):
        _, reader, peer = self.pair()
        peer.sendall(b"x" * 50)
        with self.assertRaises(LineTooLongError):
            reader.read_line(within(1), max_length=10)

    def test_stalled_peer_produces_deadline_error_not_a_hang(self):
        _, reader, _ = self.pair()
        started = time.monotonic()
        with self.assertRaises(DeadlineError):
            reader.read_exactly(4, within(0.04))
        self.assertGreaterEqual(time.monotonic() - started, 0.03)
        with self.assertRaises(DeadlineError):
            reader.read_line(within(0.02))

    def test_after_a_timeout_no_bytes_are_lost_and_the_reader_stays_usable(self):
        _, reader, peer = self.pair()
        peer.sendall(b"ab")
        with self.assertRaises(DeadlineError):
            reader.read_exactly(4, within(0.03))
        peer.sendall(b"cdef")
        self.assertEqual(reader.read_exactly(4, within(1)), b"abcd")
        self.assertEqual(reader.read_exactly(2, within(1)), b"ef")

    def test_expired_deadline_fails_at_once_unless_the_data_is_already_buffered(self):
        _, reader, peer = self.pair()
        with self.assertRaises(DeadlineError):
            reader.read_exactly(1, expired())
        peer.sendall(b"hello\n")
        self.assertEqual(reader.read_exactly(1, within(1)), b"h")
        self.assertEqual(reader.read_exactly(2, expired()), b"el")
        self.assertEqual(reader.read_line(expired()), "lo")

    def test_the_deadline_is_shared_across_operations(self):
        _, reader, peer = self.pair()
        deadline = Deadline(0.06)
        later(0.04, lambda: peer.sendall(b"abcd"))
        later(0.08, lambda: peer.sendall(b"line\n"))
        self.assertEqual(reader.read_exactly(4, deadline), b"abcd")
        # 40 ms into a 60 ms budget: the second wait must not get a fresh 60 ms
        with self.assertRaises(DeadlineError):
            reader.read_line(deadline)


class CloseTest(Base):
    def test_eof_in_the_middle_of_a_message_is_closed_error_with_partial_bytes(self):
        _, reader, peer = self.pair()
        peer.sendall(b"abc")
        peer.close()
        with self.assertRaises(ClosedError) as caught:
            reader.read_exactly(5, within(1))
        self.assertEqual(caught.exception.partial, b"abc")

    def test_eof_in_the_middle_of_a_line_reports_the_partial_line(self):
        _, reader, peer = self.pair()
        peer.sendall(b"par")
        peer.close()
        with self.assertRaises(ClosedError) as caught:
            reader.read_line(within(1))
        self.assertEqual(caught.exception.partial, b"par")

    def test_eof_between_messages_is_closed_error_with_an_empty_partial(self):
        _, reader, peer = self.pair()
        peer.sendall(b"abc")
        peer.close()
        self.assertEqual(reader.read_exactly(3, within(1)), b"abc")
        with self.assertRaises(ClosedError) as caught:
            reader.read_exactly(1, within(1))
        self.assertEqual(caught.exception.partial, b"")
        with self.assertRaises(ClosedError) as caught:
            reader.read_line(within(1))
        self.assertEqual(caught.exception.partial, b"")

    def test_a_close_wakes_a_reader_that_is_already_waiting(self):
        _, reader, peer = self.pair()

        def finish():
            peer.sendall(b"xy")
            peer.close()

        later(0.02, finish)
        with self.assertRaises(ClosedError) as caught:
            reader.read_exactly(4, within(1))
        self.assertEqual(caught.exception.partial, b"xy")

    def test_a_reset_is_reset_error_distinct_from_timeout_and_close(self):
        _, reader, peer = self.pair()
        reset(peer)
        with self.assertRaises(ResetError) as caught:
            reader.read_exactly(5, within(1))
        self.assertNotIsInstance(caught.exception, (ClosedError, DeadlineError))
        with self.assertRaises(ResetError):
            reader.read_line(within(1))


class WriteTest(Base):
    def test_write_all_delivers_every_byte(self):
        client, _, peer = self.pair()
        lesson.write_all(client, b"hello ", within(1))
        lesson.write_all(client, "world", within(1))
        client.shutdown(socket.SHUT_WR)
        peer.settimeout(2)
        received = b""
        while True:
            chunk = peer.recv(4096)
            if not chunk:
                break
            received += chunk
        self.assertEqual(received, b"hello world")

    def test_write_all_times_out_when_the_peer_stops_reading(self):
        client, _, _peer = self.pair()
        with self.assertRaises(DeadlineError):
            lesson.write_all(client, bytes(64 * 1024 * 1024), within(0.05))

    def test_write_all_with_an_expired_deadline_fails_at_once(self):
        client, _, _ = self.pair()
        with self.assertRaises(DeadlineError):
            lesson.write_all(client, b"x", expired())


class ConnectTest(Base):
    def test_connect_within_connects_to_a_listening_server(self):
        sock = self.track(lesson.connect_within(HOST, self.port, within(1)))
        peer, _ = self.listener.accept()
        self.track(peer)
        peer.sendall(b"hi")
        self.assertEqual(Reader(sock).read_exactly(2, within(1)), b"hi")

    def test_connect_within_with_an_expired_deadline_does_not_dial(self):
        with self.assertRaises(DeadlineError):
            lesson.connect_within(HOST, self.port, expired())
        self.listener.settimeout(0.05)
        with self.assertRaises(TimeoutError):
            self.listener.accept()

    def test_connect_within_passes_a_refused_connection_through_unchanged(self):
        probe = socket.socket()
        probe.bind((HOST, 0))
        port = probe.getsockname()[1]
        probe.close()
        with self.assertRaises(ConnectionRefusedError):
            lesson.connect_within(HOST, port, within(1))


class RequestTest(Base):
    def start(self, payload, deadline):
        """Runs request() on a thread and returns (peer, result) once the server accepted."""
        result = {}

        def run():
            try:
                result["value"] = lesson.request(HOST, self.port, payload, deadline)
            except BaseException as err:  # noqa: BLE001 - handed back to the test thread
                result["error"] = err

        thread = threading.Thread(target=run, daemon=True)
        thread.start()
        peer, _ = self.listener.accept()
        self.track(peer)
        return peer, thread, result

    def wait_for_eof(self, peer):
        peer.settimeout(2)
        while peer.recv(4096):
            pass

    def test_request_returns_the_reply_line(self):
        peer, thread, result = self.start("PING\n", within(1))
        peer.settimeout(2)
        self.assertEqual(peer.recv(4096), b"PING\n")
        peer.sendall(b"PONG\r\n")
        thread.join(2)
        self.assertEqual(result.get("value"), "PONG")
        self.wait_for_eof(peer)  # the client closed its socket

    def test_one_budget_covers_connect_write_and_a_slowly_arriving_reply(self):
        peer, thread, result = self.start(b"PING\n", Deadline(0.06))
        later(0.04, lambda: peer.sendall(b"PO"))
        later(0.08, lambda: peer.sendall(b"NG\n"))
        thread.join(2)
        self.assertIsInstance(result.get("error"), DeadlineError)
        self.wait_for_eof(peer)  # the socket is not leaked on failure

    def test_a_roomy_budget_accepts_the_same_slow_reply(self):
        peer, thread, result = self.start(b"PING\n", within(2))
        later(0.02, lambda: peer.sendall(b"PO"))
        later(0.04, lambda: peer.sendall(b"NG\n"))
        thread.join(2)
        self.assertEqual(result.get("value"), "PONG")

    def test_request_reports_an_early_close_and_a_reset_distinctly(self):
        peer, thread, result = self.start(b"PING\n", within(1))
        peer.settimeout(2)
        peer.recv(4096)  # closing with unread data would send RST instead of FIN
        peer.sendall(b"PO")
        peer.close()
        thread.join(2)
        self.assertIsInstance(result.get("error"), ClosedError)
        self.assertEqual(result["error"].partial, b"PO")

        peer, thread, result = self.start(b"PING\n", within(1))
        peer.settimeout(2)
        peer.recv(4096)  # the client has finished connecting once it writes
        reset(peer)
        thread.join(2)
        self.assertIsInstance(result.get("error"), ResetError)


if __name__ == "__main__":
    unittest.main()
