import os
import socket
import struct
import sys
import unittest

TARGET = "reference" if os.environ.get("PROJECT_TARGET") == "reference" else "starter"
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", TARGET))

import dns_server as m  # noqa: E402

T = m.TYPES


# ---- independent helpers (tests must not depend on the learner's code) ----
def name_bytes(name):
    out = b""
    for label in [x for x in name.split(".") if x]:
        out += bytes([len(label)]) + label.encode()
    return out + b"\x00"


def query(name, id=0x1234, type=1, klass=1, flags=0x0100, extra_questions=()):
    header = struct.pack(">6H", id, flags, 1 + len(extra_questions), 0, 0, 0)

    def q(n, t, c):
        return name_bytes(n) + struct.pack(">HH", t, c)

    return header + q(name, type, klass) + b"".join(q(e, 1, 1) for e in extra_questions)


def msg(id=1, flags=None, questions=(), answers=()):
    return m.Message(id, flags or m.Flags(), list(questions), list(answers))


def rec(name, type, data, ttl=1):
    return m.Record(name, type, ttl, data)


ZONE = [
    m.ZoneRecord("example.com", "A", 300, "93.184.216.34"),
    m.ZoneRecord("example.com", "AAAA", 300, "2001:db8::1"),
    m.ZoneRecord("example.com", "MX", 3600, m.MX(10, "mail.example.com")),
    m.ZoneRecord("example.com", "MX", 3600, m.MX(20, "backup.example.com")),
    m.ZoneRecord("example.com", "TXT", 60, ["v=spf1 -all"]),
    m.ZoneRecord("example.com", "NS", 3600, "ns1.example.com"),
    m.ZoneRecord("mail.example.com", "A", 300, "192.0.2.25"),
    m.ZoneRecord("www.example.com", "CNAME", 60, "example.com"),
    m.ZoneRecord("blog.example.com", "CNAME", 60, "www.example.com"),
    m.ZoneRecord("ext.example.com", "CNAME", 60, "elsewhere.test"),
]


class NamesTest(unittest.TestCase):
    def test_encode_name(self):
        self.assertEqual(m.encode_name("www.example.com"), name_bytes("www.example.com"))
        self.assertEqual(m.encode_name("example.com."), name_bytes("example.com"))
        self.assertEqual(m.encode_name(""), b"\x00")
        self.assertEqual(m.encode_name("."), b"\x00")
        self.assertEqual(m.encode_name("héllo.com")[:7], bytes([6, 0x68, 0xC3, 0xA9, 0x6C, 0x6C, 0x6F]))

    def test_encode_name_rejects_invalid_names(self):
        with self.assertRaises(m.DnsError):
            m.encode_name("a..b")
        with self.assertRaises(m.DnsError):
            m.encode_name("a" * 64 + ".com")
        m.encode_name("a" * 63 + ".com")
        with self.assertRaises(m.DnsError):
            m.encode_name(".".join(["abcd"] * 60))
        with self.assertRaises(m.DnsError):
            m.encode_name(".leading")

    def test_decode_name_plain_pointer_chain_next_offset(self):
        buf = bytes(12) + name_bytes("example.com") + bytes([3, 0x77, 0x77, 0x77, 0xC0, 12]) + bytes([0xC0, 12 + 13])
        self.assertEqual(m.decode_name(buf, 12), ("example.com", 12 + 13))
        self.assertEqual(m.decode_name(buf, 12 + 13), ("www.example.com", 12 + 13 + 6))
        self.assertEqual(m.decode_name(buf, 12 + 13 + 6), ("www.example.com", 12 + 13 + 8))
        self.assertEqual(m.decode_name(b"\x00", 0), ("", 1))

    def test_decode_name_hostile_input_raises_dns_error(self):
        cases = {
            "self pointer": bytes([0xC0, 0x00]),
            "pointer cycle": bytes([0xC0, 0x02, 0xC0, 0x00]),
            "pointer out of range": bytes([0xC0, 0x40]),
            "label runs off the end": bytes([5, 0x61, 0x62]),
            "no terminator": bytes([1, 0x61]),
            "truncated pointer": bytes([0xC0]),
            "reserved label type 01": bytes([0x40, 0x61, 0]),
            "reserved label type 10": bytes([0x80, 0x61, 0]),
        }
        for label, buf in cases.items():
            with self.subTest(label):
                with self.assertRaises(m.DnsError):
                    m.decode_name(buf, 0)
        with self.assertRaises(m.DnsError):
            m.decode_name(b"", 0)


class MessagesTest(unittest.TestCase):
    def test_parse_a_query(self):
        parsed = m.parse_message(query("www.example.com", id=0xBEEF, type=28))
        self.assertEqual(parsed.id, 0xBEEF)
        self.assertEqual(parsed.flags, m.Flags(qr=0, opcode=0, aa=0, tc=0, rd=1, ra=0, rcode=0))
        self.assertEqual(parsed.questions, [m.Question("www.example.com", 28, 1)])
        self.assertEqual(parsed.answers, [])

    def test_parse_flag_bits(self):
        buf = query("a.b", flags=0b1_0010_1_1_1_1_000_0011)
        self.assertEqual(m.parse_message(buf).flags, m.Flags(qr=1, opcode=2, aa=1, tc=1, rd=1, ra=1, rcode=3))

    def test_build_then_parse_round_trips_every_record_type(self):
        answers = [
            rec("example.com", T["A"], "93.184.216.34", 300),
            rec("example.com", T["AAAA"], "2001:db8::1", 300),
            rec("www.example.com", T["CNAME"], "example.com", 60),
            rec("example.com", T["MX"], m.MX(10, "mail.example.com"), 3600),
            rec("example.com", T["NS"], "ns1.example.com", 3600),
            rec("example.com", T["TXT"], ["v=spf1 -all", "second string"], 5),
        ]
        data = m.build_message(msg(7, m.Flags(qr=1, aa=1, rd=1), [m.Question("example.com", 1, 1)], answers))
        parsed = m.parse_message(data)
        self.assertEqual(parsed.id, 7)
        self.assertEqual(parsed.flags, m.Flags(qr=1, opcode=0, aa=1, tc=0, rd=1, ra=0, rcode=0))
        self.assertEqual(
            [(a.name, a.type, a.ttl, a.data) for a in parsed.answers],
            [
                ("example.com", 1, 300, "93.184.216.34"),
                ("example.com", 28, 300, "2001:db8:0:0:0:0:0:1"),
                ("www.example.com", 5, 60, "example.com"),
                ("example.com", 15, 3600, m.MX(10, "mail.example.com")),
                ("example.com", 2, 3600, "ns1.example.com"),
                ("example.com", 16, 5, ["v=spf1 -all", "second string"]),
            ],
        )

    def test_build_unknown_type_is_opaque_bytes(self):
        data = m.build_message(msg(answers=[rec("a.test", 99, b"\x01\x02\x03")]))
        self.assertEqual(m.parse_message(data).answers[0].data, b"\x01\x02\x03")

    def test_build_compresses_repeated_names(self):
        data = m.build_message(
            msg(1, m.Flags(qr=1), [m.Question("www.example.com", 1, 1)], [rec("www.example.com", 1, "1.2.3.4")])
        )
        # header 12 + question (17 + 4) + answer (2-byte pointer + 10 + 4)
        self.assertEqual(len(data), 12 + 17 + 4 + 2 + 10 + 4)
        self.assertEqual(list(data[33:35]), [0xC0, 0x0C])

    def test_build_compresses_shared_suffixes_and_names_inside_rdata(self):
        plain = len(name_bytes("mail.example.com") + name_bytes("example.com"))
        data = m.build_message(msg(1, answers=[rec("example.com", T["MX"], m.MX(5, "mail.example.com"))]))
        self.assertLess(len(data), 12 + plain + 10 + 2, "the exchange name should end in a pointer to example.com")
        self.assertEqual(m.parse_message(data).answers[0].data.exchange, "mail.example.com")

    def test_build_compression_is_case_insensitive_but_preserves_first_spelling(self):
        data = m.build_message(
            msg(answers=[rec("Example.COM", 1, "1.1.1.1"), rec("example.com", 1, "2.2.2.2")])
        )
        parsed = m.parse_message(data)
        self.assertEqual(parsed.answers[0].name, "Example.COM")
        self.assertEqual(parsed.answers[1].name, "Example.COM")

    def test_parse_handles_compressed_names_produced_by_another_encoder(self):
        header = bytes([0, 9, 0x81, 0x80, 0, 1, 0, 1, 0, 0, 0, 0])
        question = name_bytes("example.com") + bytes([0, 1, 0, 1])
        answer = bytes([0xC0, 12, 0, 1, 0, 1, 0, 0, 0x0E, 0x10, 0, 4, 10, 0, 0, 7])
        parsed = m.parse_message(header + question + answer)
        self.assertEqual(parsed.answers, [m.Record("example.com", 1, 3600, "10.0.0.7", 1)])

    def test_parse_raises_dns_error_on_truncated_or_inconsistent_packets(self):
        good = m.build_message(
            msg(1, questions=[m.Question("example.com", 1, 1)], answers=[rec("example.com", 1, "1.2.3.4")])
        )
        for cut in range(len(good)):
            with self.subTest(cut=cut):
                with self.assertRaises(m.DnsError):
                    m.parse_message(good[:cut])
        lying = bytearray(good)
        struct.pack_into(">H", lying, 6, 50)  # claims 50 answers
        with self.assertRaises(m.DnsError):
            m.parse_message(bytes(lying))
        bad_rdlen = bytearray(good)
        struct.pack_into(">H", bad_rdlen, len(bad_rdlen) - 6, 200)
        with self.assertRaises(m.DnsError):
            m.parse_message(bytes(bad_rdlen))


class ServerTest(unittest.TestCase):
    def start(self, zone):
        server = m.create_dns_server(zone)
        self.addCleanup(server.close)
        return server.address[1]

    def send(self, port, packet):
        client = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        self.addCleanup(client.close)
        client.sendto(packet, ("127.0.0.1", port))
        return client

    def ask(self, port, packet):
        client = self.send(port, packet)
        client.settimeout(1.5)
        data, _ = client.recvfrom(65535)
        return data

    def ask_parsed(self, port, packet):
        return m.parse_message(self.ask(port, packet))

    def expect_silence(self, port, packet):
        client = self.send(port, packet)
        client.settimeout(0.25)
        with self.assertRaises(socket.timeout):
            client.recvfrom(65535)

    def test_answers_a_queries_authoritatively(self):
        port = self.start(ZONE)
        r = self.ask_parsed(port, query("example.com", id=0xABCD, type=1))
        self.assertEqual(r.id, 0xABCD)
        self.assertEqual(r.flags, m.Flags(qr=1, opcode=0, aa=1, tc=0, rd=1, ra=0, rcode=0))
        self.assertEqual(r.questions, [m.Question("example.com", 1, 1)])
        self.assertEqual([(a.name, a.type, a.ttl, a.data) for a in r.answers], [("example.com", 1, 300, "93.184.216.34")])

    def test_names_match_case_insensitively_and_the_asked_spelling_is_echoed(self):
        port = self.start(ZONE)
        r = self.ask_parsed(port, query("ExAmPlE.CoM", type=1))
        self.assertEqual(len(r.answers), 1)
        self.assertEqual(r.answers[0].name, "ExAmPlE.CoM")

    def test_multiple_records_of_one_type_mx_txt_aaaa(self):
        port = self.start(ZONE)
        mx = self.ask_parsed(port, query("example.com", type=15))
        self.assertEqual([a.data for a in mx.answers], [m.MX(10, "mail.example.com"), m.MX(20, "backup.example.com")])
        txt = self.ask_parsed(port, query("example.com", type=16))
        self.assertEqual(txt.answers[0].data, ["v=spf1 -all"])
        aaaa = self.ask_parsed(port, query("example.com", type=28))
        self.assertEqual(aaaa.answers[0].data, "2001:db8:0:0:0:0:0:1")

    def test_nxdomain_for_unknown_names_noerror_empty_for_missing_types(self):
        port = self.start(ZONE)
        nx = self.ask_parsed(port, query("nope.example.com", type=1))
        self.assertEqual(nx.flags.rcode, 3)
        self.assertEqual(nx.flags.aa, 1)
        self.assertEqual(nx.answers, [])
        nodata = self.ask_parsed(port, query("mail.example.com", type=28))
        self.assertEqual(nodata.flags.rcode, 0)
        self.assertEqual(nodata.answers, [])

    def test_cname_chains_are_followed_inside_the_zone(self):
        port = self.start(ZONE)
        www = self.ask_parsed(port, query("www.example.com", type=1))
        self.assertEqual([(a.name, a.type, a.data) for a in www.answers], [("www.example.com", 5, "example.com"), ("example.com", 1, "93.184.216.34")])
        blog = self.ask_parsed(port, query("blog.example.com", type=1))
        self.assertEqual([a.type for a in blog.answers], [5, 5, 1])
        ext = self.ask_parsed(port, query("ext.example.com", type=1))
        self.assertEqual([(a.type, a.data) for a in ext.answers], [(5, "elsewhere.test")])
        as_cname = self.ask_parsed(port, query("www.example.com", type=5))
        self.assertEqual([a.type for a in as_cname.answers], [5])

    def test_a_cname_loop_terminates(self):
        port = self.start([m.ZoneRecord("a.test", "CNAME", 1, "b.test"), m.ZoneRecord("b.test", "CNAME", 1, "a.test")])
        r = self.ask_parsed(port, query("a.test", type=1))
        self.assertLessEqual(len(r.answers), 9)
        self.assertEqual(r.flags.rcode, 0)

    def test_any_returns_every_record_at_the_name(self):
        port = self.start(ZONE)
        r = self.ask_parsed(port, query("example.com", type=255))
        self.assertEqual(len(r.answers), 6)

    def test_rejects_unsupported_opcodes_and_classes(self):
        port = self.start(ZONE)
        notimp = self.ask_parsed(port, query("example.com", flags=0x2800 | 0x0100))
        self.assertEqual(notimp.flags.rcode, 4)
        refused = self.ask_parsed(port, query("example.com", klass=3))
        self.assertEqual(refused.flags.rcode, 5)

    def test_malformed_packets_get_formerr_with_the_same_id_tiny_ones_are_dropped(self):
        port = self.start(ZONE)
        truncated = query("example.com", id=0x4242)[:20]
        r = self.ask_parsed(port, truncated)
        self.assertEqual(r.id, 0x4242)
        self.assertEqual(r.flags.qr, 1)
        self.assertEqual(r.flags.rcode, 1)
        self.expect_silence(port, b"\x01")
        two = self.ask_parsed(port, query("example.com", id=5, extra_questions=["example.org"]))
        self.assertEqual(two.flags.rcode, 1)

    def test_ignores_responses_so_it_cannot_be_used_for_reflection_loops(self):
        port = self.start(ZONE)
        self.expect_silence(port, query("example.com", flags=0x8180))

    def test_oversized_answers_are_truncated_with_tc_set(self):
        records = [m.ZoneRecord("big.test", "A", 1, f"10.0.0.{i}") for i in range(60)]
        port = self.start(records)
        reply = self.ask(port, query("big.test", type=1))
        self.assertLessEqual(len(reply), 512)
        r = m.parse_message(reply)
        self.assertEqual(r.flags.tc, 1)
        self.assertEqual(r.answers, [])
        self.assertEqual(len(r.questions), 1)

    def test_server_survives_garbage_and_keeps_answering(self):
        port = self.start(ZONE)
        for junk in (b"", b"\xff" * 40, bytes([0xC0, 0x0C]) * 30):
            self.send(port, junk)
        r = self.ask_parsed(port, query("example.com", type=1))
        self.assertEqual(len(r.answers), 1)

    def test_a_raw_socket_sees_the_same_bytes_a_resolver_would(self):
        # Python's standard library has no resolver that can target a custom server,
        # so check the wire format directly: pointer in the answer name, exact RDATA.
        port = self.start(ZONE)
        reply = self.ask(port, query("example.com", id=0x0102, type=1))
        question_end = 12 + len(name_bytes("example.com")) + 4
        self.assertEqual(reply[:2], b"\x01\x02")
        self.assertEqual(reply[4:12], bytes([0, 1, 0, 1, 0, 0, 0, 0]))
        self.assertEqual(reply[question_end : question_end + 2], bytes([0xC0, 12]))
        self.assertEqual(reply[-4:], bytes([93, 184, 216, 34]))
        self.assertEqual(reply[-6:-4], bytes([0, 4]))


if __name__ == "__main__":
    unittest.main()
