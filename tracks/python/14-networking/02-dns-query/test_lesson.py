import os
import socket
import struct
import sys
import threading
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)


# ---- helpers to hand-build wire messages ----
def u16(n):
    return struct.pack(">H", n)


def name(s):
    out = b""
    for label in [x for x in s.split(".") if x]:
        out += bytes([len(label)]) + label.encode()
    return out + b"\x00"


def ptr(offset):
    return u16(0xC000 | offset)


def question(n, qtype=1):
    return n + u16(qtype) + u16(1)


def record(n, rtype, ttl, rdata):
    return n + u16(rtype) + u16(1) + struct.pack(">I", ttl) + u16(len(rdata)) + rdata


def message(id=0x1234, flags=0x8180, qd=(), an=()):
    return struct.pack(">HHHHHH", id, flags, len(qd), len(an), 0, 0) + b"".join(qd) + b"".join(an)


class FakeServer:
    """A UDP server on 127.0.0.1 port 0 that runs handler(query, send) for each datagram."""

    def __init__(self, handler):
        self.sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        self.sock.bind(("127.0.0.1", 0))
        self.sock.settimeout(0.05)
        self.port = self.sock.getsockname()[1]
        self.seen = []
        self.handler = handler
        self.stop = threading.Event()
        self.thread = threading.Thread(target=self._run, daemon=True)
        self.thread.start()

    def _run(self):
        while not self.stop.is_set():
            try:
                data, addr = self.sock.recvfrom(4096)
            except socket.timeout:
                continue
            except OSError:
                return
            self.seen.append(data)
            self.handler(data, lambda reply, a=addr: self.sock.sendto(reply, a), addr)

    def close(self):
        self.stop.set()
        self.thread.join(2)
        self.sock.close()


class NameTest(unittest.TestCase):
    def test_labels_and_zero_byte(self):
        self.assertEqual(lesson.encode_name("example.com"), b"\x07example\x03com\x00")

    def test_trailing_dot_and_root(self):
        self.assertEqual(lesson.encode_name("a.b."), lesson.encode_name("a.b"))
        self.assertEqual(lesson.encode_name(""), b"\x00")
        self.assertEqual(lesson.encode_name("."), b"\x00")

    def test_rejects_bad_names(self):
        for bad in ["a..b", ".a", "x" * 64 + ".com", ".".join(["ab"] * 130), "bücher.de"]:
            with self.assertRaises(ValueError, msg=bad):
                lesson.encode_name(bad)
        lesson.encode_name("x" * 63 + ".com")

    def test_exactly_255_bytes(self):
        n = ".".join("a" * k for k in (63, 63, 63, 61))
        self.assertEqual(len(lesson.encode_name(n)), 255)
        with self.assertRaises(ValueError):
            lesson.encode_name(n + "b")


class BuildQueryTest(unittest.TestCase):
    def test_exact_bytes(self):
        q = lesson.build_query(0xABCD, "example.com")
        expected = u16(0xABCD) + u16(0x0100) + u16(1) + u16(0) + u16(0) + u16(0) + lesson.encode_name("example.com") + u16(1) + u16(1)
        self.assertEqual(q, expected)
        self.assertEqual(len(q), 12 + 13 + 4)

    def test_type_and_rd(self):
        q = lesson.build_query(1, "a.io", type="AAAA", rd=False)
        self.assertEqual(q[2:4], b"\x00\x00")
        self.assertEqual(q[-4:-2], u16(28))
        self.assertEqual(q[-2:], u16(1))
        self.assertEqual(lesson.build_query(1, "a.io", type="CNAME")[-4:-2], u16(5))

    def test_validation(self):
        for bad_id in (-1, 65536, 1.5):
            with self.assertRaises(ValueError):
                lesson.build_query(bad_id, "a.io")
        with self.assertRaises(ValueError):
            lesson.build_query(1, "a.io", type="MX")
        self.assertEqual(lesson.build_query(65535, "a.io")[:2], b"\xff\xff")

    def test_query_decodes_as_question(self):
        res = lesson.decode_response(lesson.build_query(7, "Example.COM", type="AAAA"))
        self.assertEqual(res["id"], 7)
        self.assertFalse(res["qr"])
        self.assertTrue(res["rd"])
        self.assertEqual(res["questions"], [{"name": "Example.COM", "type": "AAAA"}])
        self.assertEqual(res["answers"], [])


class DecodeTest(unittest.TestCase):
    def test_header_flags(self):
        flags = 0x8000 | (2 << 11) | 0x0400 | 0x0200 | 0x0100 | 0x0080 | 3
        res = lesson.decode_response(message(id=0xBEEF, flags=flags))
        self.assertEqual(
            (res["id"], res["qr"], res["opcode"], res["aa"], res["tc"], res["rd"], res["ra"], res["rcode"]),
            (0xBEEF, True, 2, True, True, True, True, 3),
        )
        plain = lesson.decode_response(message(flags=0x8000))
        self.assertEqual([plain[k] for k in ("aa", "tc", "rd", "ra", "rcode", "opcode")], [False, False, False, False, 0, 0])

    def test_a_answer_with_pointer_to_question(self):
        buf = message(qd=[question(name("example.com"))], an=[record(ptr(12), 1, 300, bytes([93, 184, 216, 34]))])
        res = lesson.decode_response(buf)
        self.assertEqual(res["questions"], [{"name": "example.com", "type": "A"}])
        self.assertEqual(res["answers"], [{"name": "example.com", "type": "A", "ttl": 300, "data": "93.184.216.34"}])

    def test_aaaa_format(self):
        addr = bytes.fromhex("20010db8000000000000000000000001")
        res = lesson.decode_response(message(qd=[question(name("v6.test"), 28)], an=[record(ptr(12), 28, 60, addr)]))
        self.assertEqual(res["answers"][0]["type"], "AAAA")
        self.assertEqual(res["answers"][0]["data"], "2001:0db8:0000:0000:0000:0000:0000:0001")
        ff = lesson.decode_response(message(an=[record(name("x"), 28, 1, b"\xab" * 16)]))
        self.assertEqual(ff["answers"][0]["data"], ":".join(["abab"] * 8))

    def test_cname_target_uses_suffix_pointer(self):
        q = question(name("www.example.com"))  # www at 12, example.com at 16
        target = b"\x03web" + ptr(16)
        a = record(b"\x03web" + ptr(16), 1, 30, bytes([10, 0, 0, 1]))
        res = lesson.decode_response(message(qd=[q], an=[record(ptr(12), 5, 120, target), a]))
        self.assertEqual(res["answers"][0], {"name": "www.example.com", "type": "CNAME", "ttl": 120, "data": "web.example.com"})
        self.assertEqual(res["answers"][1], {"name": "web.example.com", "type": "A", "ttl": 30, "data": "10.0.0.1"})

    def test_pointer_to_pointer(self):
        q = question(name("a.example.com"))
        first = record(ptr(12), 1, 1, bytes([1, 1, 1, 1]))
        second = record(ptr(12 + len(q)), 1, 2, bytes([2, 2, 2, 2]))
        res = lesson.decode_response(message(qd=[q], an=[first, second]))
        self.assertEqual([a["name"] for a in res["answers"]], ["a.example.com"] * 2)
        self.assertEqual([a["data"] for a in res["answers"]], ["1.1.1.1", "2.2.2.2"])

    def test_unknown_type(self):
        res = lesson.decode_response(message(an=[record(name("t.io"), 16, 5, b"\x03abc")]))
        self.assertEqual(res["answers"], [{"name": "t.io", "type": 16, "ttl": 5, "data": "03616263"}])

    def test_ttl_is_unsigned(self):
        res = lesson.decode_response(message(an=[record(name("t.io"), 1, 0xFFFFFFFE, bytes([1, 2, 3, 4]))]))
        self.assertEqual(res["answers"][0]["ttl"], 4294967294)

    def test_nxdomain(self):
        res = lesson.decode_response(message(flags=0x8183, qd=[question(name("nope.test"))]))
        self.assertEqual(res["rcode"], 3)
        self.assertEqual(res["answers"], [])

    def test_every_truncated_prefix_is_rejected(self):
        full = message(
            qd=[question(name("example.com"))],
            an=[record(ptr(12), 1, 300, bytes([1, 2, 3, 4])), record(ptr(12), 28, 5, b"\x01" * 16)],
        )
        lesson.decode_response(full)
        for n in range(len(full)):
            with self.assertRaises(ValueError, msg=f"prefix of {n} bytes"):
                lesson.decode_response(full[:n])

    def test_pointer_loops_are_rejected(self):
        with self.assertRaises(ValueError):
            lesson.decode_response(message(an=[record(ptr(12), 1, 1, bytes([1, 1, 1, 1]))]))
        loop = struct.pack(">HHHHHH", 1, 0x8180, 1, 0, 0, 0) + ptr(14) + ptr(12) + u16(1) + u16(1)
        with self.assertRaises(ValueError):
            lesson.decode_response(loop)

    def test_forward_pointer_is_rejected(self):
        buf = message(qd=[question(name("a.b"))], an=[record(ptr(0x3FFF), 1, 1, bytes([1, 1, 1, 1]))])
        with self.assertRaises(ValueError):
            lesson.decode_response(buf)

    def test_bad_lengths_and_reserved_labels(self):
        with self.assertRaises(ValueError):
            lesson.decode_response(message(an=[record(name("a.b"), 1, 1, bytes([1, 2, 3]))]))
        with self.assertRaises(ValueError):
            lesson.decode_response(message(an=[record(name("a.b"), 28, 1, bytes(4))]))
        with self.assertRaises(ValueError):
            lesson.decode_response(message(qd=[b"\x80\x01\x00" + u16(1) + u16(1)]))

    def test_rdlength_past_end(self):
        rr = bytearray(record(name("a.b"), 1, 1, bytes([1, 2, 3, 4])))
        rr[-6:-4] = u16(200)
        with self.assertRaises(ValueError):
            lesson.decode_response(message(an=[bytes(rr)]))

    def test_counts_promise_too_much(self):
        buf = bytearray(message(an=[record(name("a.b"), 1, 1, bytes([1, 2, 3, 4]))]))
        buf[6:8] = u16(2)
        with self.assertRaises(ValueError):
            lesson.decode_response(bytes(buf))


class AddressesForTest(unittest.TestCase):
    def test_follows_chain_and_filters_type(self):
        res = {"answers": [
            {"name": "www.example.com", "type": "CNAME", "ttl": 1, "data": "edge.cdn.net"},
            {"name": "edge.cdn.net", "type": "CNAME", "ttl": 1, "data": "Node7.CDN.net"},
            {"name": "node7.cdn.net", "type": "A", "ttl": 1, "data": "10.0.0.7"},
            {"name": "node7.cdn.net", "type": "A", "ttl": 1, "data": "10.0.0.8"},
            {"name": "node7.cdn.net", "type": "AAAA", "ttl": 1, "data": "::1"},
            {"name": "other.net", "type": "A", "ttl": 1, "data": "9.9.9.9"},
        ]}
        self.assertEqual(lesson.addresses_for(res, "WWW.example.com."), ["10.0.0.7", "10.0.0.8"])
        self.assertEqual(lesson.addresses_for(res, "www.example.com", "AAAA"), ["::1"])
        self.assertEqual(lesson.addresses_for(res, "missing.test"), [])

    def test_cname_loop_terminates(self):
        res = {"answers": [
            {"name": "a.test", "type": "CNAME", "ttl": 1, "data": "b.test"},
            {"name": "b.test", "type": "CNAME", "ttl": 1, "data": "a.test"},
        ]}
        self.assertEqual(lesson.addresses_for(res, "a.test"), [])


class ResolveTest(unittest.TestCase):
    def serve(self, handler):
        srv = FakeServer(handler)
        self.addCleanup(srv.close)
        return srv

    def test_query_and_answer(self):
        def handler(q, send, addr):
            send(message(id=struct.unpack(">H", q[:2])[0], qd=[q[12:]], an=[record(ptr(12), 1, 60, bytes([127, 0, 0, 9]))]))

        srv = self.serve(handler)
        res = lesson.resolve(srv.port, "svc.test", id=0x4242, timeout=1.0)
        self.assertEqual(res["id"], 0x4242)
        self.assertEqual(res["rcode"], 0)
        self.assertEqual(lesson.addresses_for(res, "svc.test"), ["127.0.0.9"])
        self.assertEqual(srv.seen[0], lesson.build_query(0x4242, "svc.test"))

    def test_type_is_sent(self):
        def handler(q, send, addr):
            send(message(id=struct.unpack(">H", q[:2])[0], qd=[q[12:]], an=[record(ptr(12), 28, 1, bytes(16))]))

        srv = self.serve(handler)
        res = lesson.resolve(srv.port, "v6.test", type="AAAA", id=5, timeout=1.0)
        self.assertEqual(srv.seen[0][-4:-2], u16(28))
        self.assertEqual(res["answers"][0]["type"], "AAAA")

    def test_nxdomain_is_a_response(self):
        srv = self.serve(lambda q, send, addr: send(message(id=struct.unpack(">H", q[:2])[0], flags=0x8183, qd=[q[12:]])))
        res = lesson.resolve(srv.port, "nope.test", id=9, timeout=1.0)
        self.assertEqual(res["rcode"], 3)
        self.assertEqual(res["answers"], [])

    def test_wrong_id_is_ignored(self):
        def handler(q, send, addr):
            i = struct.unpack(">H", q[:2])[0]
            send(message(id=i ^ 1, qd=[q[12:]], an=[record(ptr(12), 1, 1, bytes([6, 6, 6, 6]))]))
            send(message(id=i, qd=[q[12:]], an=[record(ptr(12), 1, 1, bytes([1, 2, 3, 4]))]))

        srv = self.serve(handler)
        res = lesson.resolve(srv.port, "spoof.test", id=100, timeout=1.0)
        self.assertEqual([a["data"] for a in res["answers"]], ["1.2.3.4"])

    def test_other_source_port_is_ignored(self):
        evil = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        evil.bind(("127.0.0.1", 0))
        self.addCleanup(evil.close)

        def handler(q, send, addr):
            i = struct.unpack(">H", q[:2])[0]
            evil.sendto(message(id=i, qd=[q[12:]], an=[record(ptr(12), 1, 1, bytes([6, 6, 6, 6]))]), addr)
            threading.Timer(0.02, send, [message(id=i, qd=[q[12:]], an=[record(ptr(12), 1, 1, bytes([1, 2, 3, 4]))])]).start()

        srv = self.serve(handler)
        res = lesson.resolve(srv.port, "port.test", id=3, timeout=1.0)
        self.assertEqual([a["data"] for a in res["answers"]], ["1.2.3.4"])

    def test_timeout(self):
        srv = self.serve(lambda q, send, addr: None)
        with self.assertRaises(TimeoutError):
            lesson.resolve(srv.port, "slow.test", id=1, timeout=0.05)

    def test_malformed_reply_raises(self):
        srv = self.serve(lambda q, send, addr: send(q[:2] + b"\x81\x80\x00\x01"))
        with self.assertRaises(ValueError):
            lesson.resolve(srv.port, "bad.test", id=2, timeout=1.0)

    def test_invalid_name_sends_nothing(self):
        srv = self.serve(lambda q, send, addr: None)
        with self.assertRaises(ValueError):
            lesson.resolve(srv.port, "a..b", id=2, timeout=1.0)
        self.assertEqual(srv.seen, [])

    def test_many_lookups(self):
        srv = self.serve(lambda q, send, addr: send(message(id=struct.unpack(">H", q[:2])[0], qd=[q[12:]], an=[record(ptr(12), 1, 1, bytes([1, 1, 1, 1]))])))
        for i in range(20):
            self.assertEqual(lesson.resolve(srv.port, "loop.test", id=i, timeout=1.0)["id"], i)


if __name__ == "__main__":
    unittest.main()
