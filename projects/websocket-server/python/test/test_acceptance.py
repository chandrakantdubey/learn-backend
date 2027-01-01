import json
import os
import re
import socket
import socketserver
import struct
import sys
import threading
import time
import unittest

TARGET = "reference" if os.environ.get("PROJECT_TARGET") == "reference" else "starter"
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", TARGET))
import websocket_server as m  # noqa: E402

MASK = bytes([0x37, 0xFA, 0x21, 0x3D])
KEY = "dGhlIHNhbXBsZSBub25jZQ=="


# ---- independent, minimal helpers used only by the tests ----
def raw_frame(opcode, payload=b"", *, fin=True, rsv=0, mask=MASK, len_form=None):
    n = len(payload)
    form = len_form or (7 if n < 126 else 16 if n <= 0xFFFF else 64)
    out = bytes([(0x80 if fin else 0) | rsv | opcode])
    m_bit = 0x80 if mask else 0
    if form == 7:
        out += bytes([m_bit | n])
    elif form == 16:
        out += bytes([m_bit | 126]) + struct.pack(">H", n)
    else:
        out += bytes([m_bit | 127]) + struct.pack(">Q", n)
    if mask:
        return out + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(payload))
    return out + payload


class Client:
    """A raw socket client that collects the HTTP head and unmasked server frames."""

    def __init__(self, port, *, headers=None, method="GET", key=KEY):
        self.sock = socket.create_connection(("127.0.0.1", port), timeout=5)
        self.head = None
        self.frames = []
        self.closed = False
        self.buffer = b""
        lines = [
            f"{method} /chat HTTP/1.1",
            "Host: localhost",
            "Upgrade: websocket",
            "Connection: Upgrade",
            f"Sec-WebSocket-Key: {key}",
            "Sec-WebSocket-Version: 13",
        ]
        for k, v in (headers or {}).items():
            lines = [line for line in lines if not line.lower().startswith(k.lower() + ":")]
            if v is not None:
                lines.append(f"{k}: {v}")
        self.sock.sendall(("\r\n".join(lines) + "\r\n\r\n").encode())
        self.thread = threading.Thread(target=self._read, daemon=True)
        self.thread.start()

    def _read(self):
        while True:
            try:
                chunk = self.sock.recv(65536)
            except OSError:
                chunk = b""
            if not chunk:
                self.closed = True
                return
            self.buffer += chunk
            if self.head is None:
                end = self.buffer.find(b"\r\n\r\n")
                if end == -1:
                    continue
                self.head = self.buffer[:end].decode("latin-1")
                self.buffer = self.buffer[end + 4 :]
            while True:
                b = self.buffer
                if len(b) < 2:
                    break
                n = b[1] & 0x7F
                off = 2
                if n == 126:
                    if len(b) < 4:
                        break
                    n = struct.unpack_from(">H", b, 2)[0]
                    off = 4
                elif n == 127:
                    if len(b) < 10:
                        break
                    n = struct.unpack_from(">Q", b, 2)[0]
                    off = 10
                if len(b) < off + n:
                    break
                self.frames.append((bool(b[0] & 0x80), b[0] & 0xF, bytes(b[off : off + n])))
                self.buffer = b[off + n :]

    def until(self, cond, seconds=1.5):
        end = time.monotonic() + seconds
        while time.monotonic() < end:
            if cond():
                return True
            time.sleep(0.005)
        return bool(cond())

    def send(self, opcode, payload=b"", **kw):
        self.sock.sendall(raw_frame(opcode, payload, **kw))

    def frame_with(self, opcode):
        return next((f for f in list(self.frames) if f[1] == opcode), None)

    def destroy(self):
        try:
            self.sock.shutdown(socket.SHUT_RDWR)  # wakes the reader thread, which holds the fd in recv
        except OSError:
            pass
        try:
            self.sock.close()
        except OSError:
            pass


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True
    block_on_close = False


class WsCase(unittest.TestCase):
    def start(self, handler_factory):
        server = Server(("127.0.0.1", 0), handler_factory())
        thread = threading.Thread(target=server.serve_forever, kwargs={"poll_interval": 0.02}, daemon=True)
        thread.start()

        def stop():
            server.shutdown()
            server.server_close()
            thread.join(5)

        self.addCleanup(stop)
        return server.server_address[1]

    def open(self, port, **kw):
        c = Client(port, **kw)
        self.addCleanup(c.destroy)
        return c

    def echo_server(self, **options):
        events = {"closes": [], "conn": None, "last": None}

        def on_connection(conn):
            events["conn"] = conn

            def on_message(data, is_binary):
                events["last"] = (data, is_binary)
                conn.send(data)

            conn.on_message = on_message
            conn.on_close = lambda code, reason: events["closes"].append((code, reason))

        port = self.start(lambda: m.websocket_handler(on_connection=on_connection, **options))
        return port, events


# ---------------------------------------------------------------- unit tests


class UnitTests(unittest.TestCase):
    def test_accept_key_matches_the_rfc_6455_example(self):
        self.assertEqual(m.accept_key(KEY), "s3pPLMBiTxaQ9kYGzzhZRbK+xOo=")

    def test_encode_frame_short_unmasked_text_frame(self):
        self.assertEqual(list(m.encode_frame(0x1, b"Hi")), [0x81, 0x02, 0x48, 0x69])

    def test_encode_frame_masked_frame_matches_the_rfc_example(self):
        key = bytes([0x37, 0xFA, 0x21, 0x3D])
        self.assertEqual(
            list(m.encode_frame(0x1, b"Hello", mask_key=key)),
            [0x81, 0x85, 0x37, 0xFA, 0x21, 0x3D, 0x7F, 0x9F, 0x4D, 0x51, 0x58],
        )

    def test_encode_frame_uses_the_shortest_length_form(self):
        f125 = m.encode_frame(0x2, bytes(125))
        self.assertEqual(f125[1], 125)
        f126 = m.encode_frame(0x2, bytes(126))
        self.assertEqual([f126[1], struct.unpack(">H", f126[2:4])[0], len(f126)], [126, 126, 130])
        big = m.encode_frame(0x2, bytes(70000))
        self.assertEqual([big[1], struct.unpack(">Q", big[2:10])[0], len(big)], [127, 70000, 70010])
        self.assertEqual(m.encode_frame(0x2, bytes(65535))[1], 126)

    def test_encode_frame_fin_flag_and_control_opcodes(self):
        self.assertEqual(m.encode_frame(0x1, b"a", fin=False)[0], 0x01)
        self.assertEqual(m.encode_frame(0x9)[0], 0x89)
        self.assertEqual(len(m.encode_frame(0x8)), 2)

    def test_frame_parser_decodes_masked_frames_of_every_length_form(self):
        for size in [0, 1, 125, 126, 300, 65535, 65536, 100000]:
            payload = b"a" * size
            parser = m.FrameParser(require_mask=True, max_payload=1 << 20)
            frames = parser.push(raw_frame(0x2, payload))
            self.assertEqual(len(frames), 1, f"size {size}")
            self.assertEqual(frames[0].opcode, 0x2, f"size {size}")
            self.assertTrue(frames[0].fin)
            self.assertEqual(frames[0].payload, payload, f"size {size}")

    def test_frame_parser_byte_at_a_time_delivery_and_several_frames_per_chunk(self):
        data = raw_frame(0x1, b"one") + raw_frame(0x1, b"b" * 200) + raw_frame(0x9, b"p")
        slow = m.FrameParser(require_mask=True)
        out = []
        for i in range(len(data)):
            out.extend(slow.push(data[i : i + 1]))
        self.assertEqual([f.opcode for f in out], [1, 1, 9])
        fast = m.FrameParser(require_mask=True).push(data)
        self.assertEqual(len(fast), 3)
        self.assertEqual(fast[0].payload, b"one")

    def test_frame_parser_preserves_fin_false_and_continuation_frames(self):
        parser = m.FrameParser(require_mask=True)
        frames = parser.push(raw_frame(0x1, b"he", fin=False) + raw_frame(0x0, b"llo"))
        self.assertEqual([(f.fin, f.opcode) for f in frames], [(False, 1), (True, 0)])

    def test_frame_parser_accepts_unmasked_frames_only_when_require_mask_is_false(self):
        unmasked = raw_frame(0x1, b"x", mask=None)
        with self.assertRaises(m.ProtocolError) as cm:
            m.FrameParser(require_mask=True).push(unmasked)
        self.assertEqual(cm.exception.code, 1002)
        self.assertEqual(m.FrameParser(require_mask=False).push(unmasked)[0].payload, b"x")

    def test_frame_parser_protocol_violations(self):
        bad = {
            "RSV1 set": raw_frame(0x1, rsv=0x40),
            "unknown opcode": raw_frame(0x3),
            "fragmented ping": raw_frame(0x9, fin=False),
            "oversized ping": raw_frame(0x9, bytes(126), len_form=16),
            "top bit of 64-bit length": bytes([0x82, 0xFF, 0x80, 0, 0, 0, 0, 0, 0, 0]) + MASK,
        }
        for name, data in bad.items():
            with self.subTest(name):
                with self.assertRaises(m.ProtocolError) as cm:
                    m.FrameParser(require_mask=True).push(data)
                self.assertEqual(cm.exception.code, 1002)

    def test_frame_parser_rejects_oversized_payloads_from_the_header_alone(self):
        parser = m.FrameParser(require_mask=True, max_payload=1000)
        header = bytes([0x82, 0x80 | 126, 0x27, 0x10]) + MASK  # announces 10000 bytes, sends none
        with self.assertRaises(m.ProtocolError) as cm:
            parser.push(header)
        self.assertEqual(cm.exception.code, 1009)
        huge = bytes([0x82, 0x80 | 127, 0, 0, 0, 1, 0, 0, 0, 0]) + MASK
        with self.assertRaises(m.ProtocolError) as cm:
            m.FrameParser(require_mask=True, max_payload=1000).push(huge)
        self.assertEqual(cm.exception.code, 1009)


# ---------------------------------------------------------------- handshake


class HandshakeTests(WsCase):
    def test_valid_upgrade_gets_101_with_the_right_accept_key(self):
        connected = []
        port = self.start(lambda: m.websocket_handler(on_connection=lambda conn: connected.append(conn)))
        c = self.open(port)
        self.assertTrue(c.until(lambda: c.head))
        self.assertRegex(c.head, r"^HTTP/1\.1 101 ")
        self.assertRegex(c.head, r"(?i)Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK\+xOo=")
        self.assertRegex(c.head, r"(?i)Upgrade: websocket")
        self.assertEqual(len(connected), 1)

    def test_bad_requests_are_rejected_and_the_socket_closed(self):
        def fail(conn):
            raise AssertionError("must not connect")

        port = self.start(lambda: m.websocket_handler(on_connection=fail))
        cases = [
            ({"headers": {"Sec-WebSocket-Key": None}}, 400),
            ({"key": "short"}, 400),
            ({"key": "AAAAAAAAAAA="}, 400),  # base64 of 8 bytes
            ({"headers": {"Upgrade": "h2c"}}, 400),
            ({"headers": {"Sec-WebSocket-Version": "8"}}, 426),
            ({"method": "POST"}, 400),
        ]
        for options, status in cases:
            with self.subTest(options=options):
                c = self.open(port, **options)
                c.until(lambda: c.closed)
                text = c.head if c.head is not None else c.buffer.decode("latin-1")
                self.assertTrue(text.startswith(f"HTTP/1.1 {status} "), text)
                self.assertTrue(c.closed)

    def test_426_advertises_the_supported_version(self):
        port = self.start(lambda: m.websocket_handler(on_connection=lambda conn: None))
        c = self.open(port, headers={"Sec-WebSocket-Version": "12"})
        c.until(lambda: c.closed)
        self.assertRegex(c.head, r"(?i)Sec-WebSocket-Version: 13")


# ---------------------------------------------------------------- connections


class ConnectionTests(WsCase):
    def test_echo_text_and_binary_messages_keep_their_type(self):
        port, _ = self.echo_server()
        c = self.open(port)
        self.assertTrue(c.until(lambda: c.head))
        c.send(0x1, "héllo".encode())
        c.send(0x2, bytes([0, 1, 2, 255]))
        self.assertTrue(c.until(lambda: len(c.frames) >= 2))
        self.assertEqual(c.frames[0][1], 0x1)
        self.assertEqual(c.frames[0][2].decode(), "héllo")
        self.assertEqual(c.frames[1][1], 0x2)
        self.assertEqual(list(c.frames[1][2]), [0, 1, 2, 255])

    def test_server_frames_are_never_masked(self):
        port, _ = self.echo_server()
        c = self.open(port)
        c.until(lambda: c.head)
        c.send(0x1, b"x")
        self.assertTrue(c.until(lambda: len(c.frames) >= 1))
        # The raw client parser assumes unmasked frames; a masked reply would have produced garbage lengths.
        self.assertEqual(c.frames[0][2], b"x")

    def test_fragmented_messages_are_reassembled_with_a_ping_in_the_middle(self):
        port, events = self.echo_server()
        c = self.open(port)
        c.until(lambda: c.head)
        c.send(0x1, b"Hel", fin=False)
        c.send(0x9, b"mid")
        c.send(0x0, b"lo ", fin=False)
        c.send(0x0, b"world")
        self.assertTrue(c.until(lambda: c.frame_with(0x1)))
        self.assertEqual(events["last"][0], "Hello world")
        self.assertEqual(c.frame_with(0xA)[2], b"mid")

    def test_ping_is_answered_with_a_pong_with_the_same_payload_and_pongs_are_ignored(self):
        port, _ = self.echo_server()
        c = self.open(port)
        c.until(lambda: c.head)
        c.send(0xA, b"unsolicited")
        c.send(0x9, b"abc")
        self.assertTrue(c.until(lambda: len(c.frames) >= 1))
        time.sleep(0.03)
        self.assertEqual([(f[1], f[2].decode()) for f in c.frames], [(0xA, "abc")])

    def test_conn_ping_sends_a_ping_frame(self):
        port, events = self.echo_server()
        c = self.open(port)
        self.assertTrue(c.until(lambda: c.head and events["conn"]))
        events["conn"].ping(b"hb")
        self.assertTrue(c.until(lambda: len(c.frames) >= 1))
        self.assertEqual((c.frames[0][1], c.frames[0][2].decode()), (0x9, "hb"))

    def test_close_handshake_from_the_client_echoes_the_code_and_calls_on_close_once(self):
        port, events = self.echo_server()
        c = self.open(port)
        c.until(lambda: c.head)
        c.send(0x8, bytes([0x03, 0xE9]) + b"bye")  # 1001
        self.assertTrue(c.until(lambda: c.closed))
        close = c.frame_with(0x8)
        self.assertEqual(struct.unpack(">H", close[2][:2])[0], 1001)
        self.assertEqual(events["closes"], [(1001, "bye")])

    def test_server_initiated_close_sends_a_close_frame_then_ends_once_the_peer_answers(self):
        port, events = self.echo_server()
        c = self.open(port)
        self.assertTrue(c.until(lambda: c.head and events["conn"]))
        events["conn"].close(1000, "done")
        self.assertTrue(c.until(lambda: c.frame_with(0x8)))
        frame = c.frame_with(0x8)
        self.assertEqual(struct.unpack(">H", frame[2][:2])[0], 1000)
        self.assertEqual(frame[2][2:].decode(), "done")
        c.send(0x8, frame[2][:2])
        self.assertTrue(c.until(lambda: c.closed))
        self.assertTrue(c.until(lambda: len(events["closes"]) >= 1))
        self.assertEqual(len(events["closes"]), 1)
        self.assertEqual(events["closes"][0][0], 1000)

    def test_abrupt_tcp_close_reports_1006(self):
        port, events = self.echo_server()
        c = self.open(port)
        c.until(lambda: c.head)
        c.destroy()
        self.assertTrue(c.until(lambda: events["closes"]))
        time.sleep(0.05)
        self.assertEqual([x[0] for x in events["closes"]], [1006])

    def test_invalid_utf8_in_a_text_message_closes_with_1007(self):
        port, events = self.echo_server()
        c = self.open(port)
        c.until(lambda: c.head)
        c.send(0x1, bytes([0xFF, 0xFE, 0xFD]))
        self.assertTrue(c.until(lambda: c.frame_with(0x8)))
        self.assertEqual(struct.unpack(">H", c.frame_with(0x8)[2][:2])[0], 1007)
        self.assertTrue(c.until(lambda: c.closed))
        self.assertEqual(events["closes"][0][0], 1007)

    def test_protocol_errors_unmasked_client_frame_close_with_1002(self):
        port, events = self.echo_server()
        c = self.open(port)
        c.until(lambda: c.head)
        c.send(0x1, b"x", mask=None)
        self.assertTrue(c.until(lambda: c.frame_with(0x8)))
        self.assertEqual(struct.unpack(">H", c.frame_with(0x8)[2][:2])[0], 1002)
        self.assertTrue(c.until(lambda: c.closed))
        self.assertEqual(len(events["closes"]), 1)

    def test_messages_above_max_payload_close_with_1009(self):
        port, _ = self.echo_server(max_payload=100)
        c = self.open(port)
        c.until(lambda: c.head)
        c.send(0x2, bytes(500))
        self.assertTrue(c.until(lambda: c.frame_with(0x8)))
        self.assertEqual(struct.unpack(">H", c.frame_with(0x8)[2][:2])[0], 1009)

    def test_fragments_that_add_up_beyond_max_payload_close_with_1009(self):
        port, _ = self.echo_server(max_payload=100)
        c = self.open(port)
        c.until(lambda: c.head)
        c.send(0x2, bytes(60), fin=False)
        c.send(0x0, bytes(60), fin=False)
        self.assertTrue(c.until(lambda: c.frame_with(0x8)))
        self.assertEqual(struct.unpack(">H", c.frame_with(0x8)[2][:2])[0], 1009)

    def test_a_continuation_frame_without_a_start_is_a_protocol_error(self):
        port, _ = self.echo_server()
        c = self.open(port)
        c.until(lambda: c.head)
        c.send(0x0, b"x")
        self.assertTrue(c.until(lambda: c.frame_with(0x8)))
        self.assertEqual(struct.unpack(">H", c.frame_with(0x8)[2][:2])[0], 1002)

    def test_large_messages_round_trip_64_bit_length_form(self):
        port, _ = self.echo_server()
        c = self.open(port)
        c.until(lambda: c.head)
        c.send(0x2, b"A" * 200_000)
        self.assertTrue(c.until(lambda: len(c.frames) >= 1, 3))
        self.assertEqual(len(c.frames[0][2]), 200_000)


# ---------------------------------------------------------------- chat


class ChatClient:
    """A minimal WebSocket client for the chat tests, built on the raw helpers above."""

    def __init__(self, case, port, name, room="lobby"):
        self.c = case.open(port)
        if not self.c.until(lambda: self.c.head):
            raise AssertionError("no handshake response")
        if not self.c.head.startswith("HTTP/1.1 101"):
            raise AssertionError(self.c.head)
        if name:
            self.send({"type": "join", "room": room, "name": name})

    @property
    def inbox(self):
        return [json.loads(f[2]) for f in list(self.c.frames) if f[1] == 0x1]

    def send(self, obj):
        self.c.send(0x1, json.dumps(obj).encode())

    def send_text(self, text):
        self.c.send(0x1, text.encode())

    def close(self):
        self.c.send(0x8, struct.pack(">H", 1000))

    def wait(self, pred, seconds=1.5):
        end = time.monotonic() + seconds
        while time.monotonic() < end:
            for msg in self.inbox:
                if pred(msg):
                    return msg
            time.sleep(0.005)
        raise AssertionError(f"timeout waiting for message; inbox={self.inbox}")


class ChatTests(WsCase):
    def test_chat_clients_can_join_talk_and_see_others(self):
        port = self.start(m.chat_handler)
        ann = ChatClient(self, port, "ann")
        self.assertEqual(ann.wait(lambda x: x["type"] == "joined"), {"type": "joined", "room": "lobby", "members": ["ann"]})

        bo = ChatClient(self, port, "bo")
        self.assertEqual(sorted(bo.wait(lambda x: x["type"] == "joined")["members"]), ["ann", "bo"])
        self.assertEqual(ann.wait(lambda x: x["type"] == "joined-notice"), {"type": "joined-notice", "name": "bo"})

        bo.send({"type": "say", "text": "hello ann"})
        expected = {"type": "message", "room": "lobby", "from": "bo", "text": "hello ann"}
        self.assertEqual(ann.wait(lambda x: x["type"] == "message"), expected)
        self.assertEqual(bo.wait(lambda x: x["type"] == "message"), expected)

    def test_chat_rooms_are_isolated_and_leaving_is_announced(self):
        port = self.start(m.chat_handler)
        a = ChatClient(self, port, "ann", "r1")
        b = ChatClient(self, port, "bo", "r1")
        c = ChatClient(self, port, "cy", "r2")
        for x in (a, b, c):
            x.wait(lambda msg: msg["type"] == "joined")
        a.send({"type": "say", "text": "only r1"})
        b.wait(lambda msg: msg["type"] == "message")
        time.sleep(0.05)
        self.assertFalse(any(msg["type"] == "message" for msg in c.inbox))
        b.close()
        self.assertEqual(a.wait(lambda msg: msg["type"] == "left"), {"type": "left", "name": "bo"})

    def test_chat_validation_errors_keep_the_connection_usable(self):
        port = self.start(m.chat_handler)
        a = ChatClient(self, port, "ann")
        b = ChatClient(self, port, None)
        a.wait(lambda x: x["type"] == "joined")

        b.send_text("{not json")
        b.wait(lambda x: x["type"] == "error")
        b.send({"type": "say", "text": "too early"})
        b.wait(lambda x: x["type"] == "error" and re.search("join", x["message"]))
        b.send({"type": "join", "room": "lobby", "name": "ann"})
        b.wait(lambda x: x["type"] == "error" and re.search("taken", x["message"]))
        b.send({"type": "join", "room": "lobby", "name": "bo"})
        b.wait(lambda x: x["type"] == "joined")
        b.send({"type": "join", "room": "other", "name": "bo2"})
        b.wait(lambda x: x["type"] == "error" and re.search("already", x["message"]))
        b.send({"type": "say", "text": "x" * 501})
        b.wait(lambda x: x["type"] == "error" and re.search("500", x["message"]))
        b.send({"type": "say", "text": "still works"})
        b.wait(lambda x: x["type"] == "message")
        self.assertFalse(b.c.closed)
        self.assertIsNone(b.c.frame_with(0x8))


if __name__ == "__main__":
    unittest.main()
