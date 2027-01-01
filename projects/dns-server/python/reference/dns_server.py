"""Authoritative DNS server over UDP, with hand-written message encoding."""

import ipaddress
import socket
import struct
import threading
from dataclasses import dataclass, field, replace


class DnsError(Exception):
    """Raised for malformed names and messages."""


TYPES = {"A": 1, "NS": 2, "CNAME": 5, "MX": 15, "TXT": 16, "AAAA": 28, "ANY": 255}
CLASS_IN = 1

MAX_UDP = 512
MAX_HOPS = 8


@dataclass
class Flags:
    qr: int = 0
    opcode: int = 0
    aa: int = 0
    tc: int = 0
    rd: int = 0
    ra: int = 0
    rcode: int = 0


@dataclass
class Question:
    name: str
    type: int
    cls: int = CLASS_IN


@dataclass
class MX:
    preference: int
    exchange: str


@dataclass
class Record:
    """A resource record. `data` depends on `type`:

    A, AAAA, CNAME, NS -> str; MX -> MX; TXT -> list[str]; other -> bytes.
    """

    name: str
    type: int
    ttl: int = 0
    data: object = b""
    cls: int = CLASS_IN


@dataclass
class Message:
    id: int
    flags: Flags = field(default_factory=Flags)
    questions: list = field(default_factory=list)
    answers: list = field(default_factory=list)


@dataclass
class ZoneRecord:
    """A record in the zone. `type` is the name: "A", "MX", ..."""

    name: str
    type: str
    ttl: int
    data: object


def _labels_of(name):
    trimmed = name[:-1] if name.endswith(".") else name
    return [] if trimmed == "" else trimmed.split(".")


def _check_labels(labels):
    total = 1
    for label in labels:
        length = len(label.encode("utf-8"))
        if length == 0:
            raise DnsError("empty label")
        if length > 63:
            raise DnsError("label too long")
        total += length + 1
    if total > 255:
        raise DnsError("name too long")


def encode_name(name):
    labels = _labels_of(name)
    _check_labels(labels)
    out = bytearray()
    for label in labels:
        raw = label.encode("utf-8")
        out.append(len(raw))
        out += raw
    out.append(0)
    return bytes(out)


def decode_name(buf, offset):
    """Return (name, next). `next` is the offset after the name at its original position."""
    labels = []
    pos = offset
    nxt = -1
    jumps = 0
    total = 0
    while True:
        if pos < 0 or pos >= len(buf):
            raise DnsError("name runs past end of message")
        length = buf[pos]
        if length == 0:
            if nxt == -1:
                nxt = pos + 1
            break
        kind = length & 0xC0
        if kind == 0xC0:
            if pos + 1 >= len(buf):
                raise DnsError("truncated pointer")
            target = ((length & 0x3F) << 8) | buf[pos + 1]
            if nxt == -1:
                nxt = pos + 2
            jumps += 1
            if jumps > 64 or target >= len(buf):
                raise DnsError("bad compression pointer")
            pos = target
            continue
        if kind != 0:
            raise DnsError("reserved label type")
        if pos + 1 + length > len(buf):
            raise DnsError("label runs past end of message")
        total += length + 1
        if total > 255:
            raise DnsError("name too long")
        labels.append(bytes(buf[pos + 1 : pos + 1 + length]).decode("utf-8", errors="replace"))
        pos += 1 + length
    return ".".join(labels), nxt


def _ipv6_packed(text):
    try:
        return ipaddress.IPv6Address(text).packed
    except ValueError as exc:
        raise DnsError(f"invalid IPv6 address {text}") from exc


def _ipv4_packed(text):
    parts = text.split(".")
    if len(parts) != 4 or not all(p.isascii() and p.isdigit() and int(p) <= 255 for p in parts):
        raise DnsError(f"invalid IPv4 address {text}")
    return bytes(int(p) for p in parts)


def parse_message(buf):
    if len(buf) < 12:
        raise DnsError("message shorter than header")
    msg_id, bits, qd, an, ns, ar = struct.unpack(">6H", buf[:12])
    flags = Flags(
        qr=(bits >> 15) & 1,
        opcode=(bits >> 11) & 0xF,
        aa=(bits >> 10) & 1,
        tc=(bits >> 9) & 1,
        rd=(bits >> 8) & 1,
        ra=(bits >> 7) & 1,
        rcode=bits & 0xF,
    )
    pos = 12

    def need(n):
        if pos + n > len(buf):
            raise DnsError("message truncated")

    questions = []
    for _ in range(qd):
        name, pos = decode_name(buf, pos)
        need(4)
        qtype, qclass = struct.unpack_from(">HH", buf, pos)
        questions.append(Question(name, qtype, qclass))
        pos += 4

    def read_record():
        nonlocal pos
        name, pos = decode_name(buf, pos)
        need(10)
        rtype, rclass, ttl, rdlen = struct.unpack_from(">HHIH", buf, pos)
        pos += 10
        need(rdlen)
        end = pos + rdlen
        if rtype == TYPES["A"]:
            if rdlen != 4:
                raise DnsError("bad A length")
            data = ".".join(str(b) for b in buf[pos:end])
        elif rtype == TYPES["AAAA"]:
            if rdlen != 16:
                raise DnsError("bad AAAA length")
            data = ":".join(f"{g:x}" for g in struct.unpack_from(">8H", buf, pos))
        elif rtype in (TYPES["CNAME"], TYPES["NS"]):
            data = decode_name(buf, pos)[0]
        elif rtype == TYPES["MX"]:
            if rdlen < 3:
                raise DnsError("bad MX length")
            data = MX(struct.unpack_from(">H", buf, pos)[0], decode_name(buf, pos + 2)[0])
        elif rtype == TYPES["TXT"]:
            data = []
            p = pos
            while p < end:
                n = buf[p]
                p += 1
                if p + n > end:
                    raise DnsError("bad TXT string")
                data.append(bytes(buf[p : p + n]).decode("utf-8", errors="replace"))
                p += n
        else:
            data = bytes(buf[pos:end])
        pos = end
        return Record(name, rtype, ttl, data, rclass)

    answers = [read_record() for _ in range(an)]
    for _ in range(ns + ar):
        read_record()
    return Message(msg_id, flags, questions, answers)


def build_message(msg):
    out = bytearray()
    names = {}  # lowercase suffix -> offset

    def u16(n):
        out.extend(struct.pack(">H", n & 0xFFFF))

    def write_name(name):
        labels = _labels_of(name)
        _check_labels(labels)
        for i in range(len(labels)):
            suffix = ".".join(labels[i:]).lower()
            if suffix in names:
                u16(0xC000 | names[suffix])
                return
            if len(out) < 0x4000:
                names[suffix] = len(out)
            raw = labels[i].encode("utf-8")
            out.append(len(raw))
            out.extend(raw)
        out.append(0)

    f = msg.flags
    u16(msg.id)
    u16((f.qr << 15) | (f.opcode << 11) | (f.aa << 10) | (f.tc << 9) | (f.rd << 8) | (f.ra << 7) | f.rcode)
    u16(len(msg.questions))
    u16(len(msg.answers))
    u16(0)
    u16(0)

    for q in msg.questions:
        write_name(q.name)
        u16(q.type)
        u16(q.cls)

    for a in msg.answers:
        write_name(a.name)
        u16(a.type)
        u16(a.cls)
        out.extend(struct.pack(">I", a.ttl & 0xFFFFFFFF))
        len_at = len(out)
        u16(0)
        if a.type == TYPES["A"]:
            out.extend(_ipv4_packed(a.data))
        elif a.type == TYPES["AAAA"]:
            out.extend(_ipv6_packed(a.data))
        elif a.type in (TYPES["CNAME"], TYPES["NS"]):
            write_name(a.data)
        elif a.type == TYPES["MX"]:
            u16(a.data.preference)
            write_name(a.data.exchange)
        elif a.type == TYPES["TXT"]:
            for s in a.data:
                raw = s.encode("utf-8")
                if len(raw) > 255:
                    raise DnsError("TXT string too long")
                out.append(len(raw))
                out.extend(raw)
        else:
            out.extend(a.data)
        rdlen = len(out) - len_at - 2
        out[len_at : len_at + 2] = struct.pack(">H", rdlen)
    return bytes(out)


def _resolve(by_name, name, qtype):
    answers = []
    current = name[:-1] if name.endswith(".") else name
    exists = False
    for hop in range(MAX_HOPS + 1):
        records = by_name.get(current.lower())
        if not records:
            break
        exists = True
        label = name if hop == 0 else current
        direct = [r for r in records if qtype == TYPES["ANY"] or TYPES.get(r.type) == qtype]
        if direct:
            answers.extend(Record(label, TYPES[r.type], r.ttl, r.data) for r in direct)
            break
        cname = next((r for r in records if r.type == "CNAME"), None)
        if cname is None or qtype == TYPES["CNAME"]:
            break
        answers.append(Record(label, TYPES["CNAME"], cname.ttl, cname.data))
        current = cname.data[:-1] if cname.data.endswith(".") else cname.data
    return exists, answers


def make_handler(zone):
    """Return handle(packet: bytes) -> bytes | None. None means: drop the packet."""
    by_name = {}
    for r in zone:
        key = (r.name[:-1] if r.name.endswith(".") else r.name).lower()
        by_name.setdefault(key, []).append(r)

    def handle(packet):
        try:
            query = parse_message(packet)
        except DnsError:
            if len(packet) < 2:
                return None
            return build_message(Message(struct.unpack(">H", packet[:2])[0], Flags(qr=1, rcode=1)))
        if query.flags.qr:
            return None
        flags = Flags(qr=1, opcode=query.flags.opcode, aa=1, rd=query.flags.rd, ra=0, rcode=0)
        if len(query.questions) != 1:
            response = Message(query.id, replace(flags, aa=0, rcode=1))
        elif query.flags.opcode != 0:
            response = Message(query.id, replace(flags, aa=0, rcode=4))
        elif query.questions[0].cls != CLASS_IN:
            response = Message(query.id, replace(flags, aa=0, rcode=5), query.questions)
        else:
            q = query.questions[0]
            exists, answers = _resolve(by_name, q.name, q.type)
            response = Message(query.id, replace(flags, rcode=0 if exists else 3), query.questions, answers)
        data = build_message(response)
        if len(data) > MAX_UDP:
            data = build_message(replace(response, flags=replace(response.flags, tc=1), answers=[]))
        return data

    return handle


class DnsServer:
    """A UDP server bound to (host, port). Provided: it calls `handler` for each datagram."""

    def __init__(self, handler, host="127.0.0.1", port=0):
        self._handler = handler
        self._sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        self._sock.bind((host, port))
        self._sock.settimeout(0.05)
        self._stop = threading.Event()
        self._thread = threading.Thread(target=self._serve, daemon=True)
        self._thread.start()

    @property
    def address(self):
        return self._sock.getsockname()

    def _serve(self):
        while not self._stop.is_set():
            try:
                data, peer = self._sock.recvfrom(65535)
            except socket.timeout:
                continue
            except OSError:
                return
            try:
                reply = self._handler(data)
            except Exception:  # a bad packet must never kill the server
                continue
            if reply is not None:
                try:
                    self._sock.sendto(reply, peer)
                except OSError:
                    pass

    def close(self):
        self._stop.set()
        self._thread.join()
        self._sock.close()

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()


def create_dns_server(zone, host="127.0.0.1", port=0):
    """Bind a UDP socket, start answering queries from `zone`, and return the DnsServer."""
    return DnsServer(make_handler(zone), host, port)
