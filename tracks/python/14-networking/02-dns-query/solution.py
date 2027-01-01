import os
import socket
import struct
import time

TYPES = {"A": 1, "CNAME": 5, "AAAA": 28}
_TYPE_NAMES = {1: "A", 5: "CNAME", 28: "AAAA"}
_MAX_NAME = 255


class MalformedMessage(ValueError):
    pass


def encode_name(name):
    if not isinstance(name, str) or not name.isascii():
        raise ValueError("name must be an ASCII string")
    if name.endswith("."):
        name = name[:-1]
    out = bytearray()
    if name:
        for label in name.split("."):
            if not label:
                raise ValueError("empty label")
            if len(label) > 63:
                raise ValueError("label longer than 63 bytes")
            out.append(len(label))
            out += label.encode("ascii")
    out.append(0)
    if len(out) > _MAX_NAME:
        raise ValueError("name longer than 255 bytes")
    return bytes(out)


def build_query(id, name, type="A", rd=True):
    if not isinstance(id, int) or isinstance(id, bool) or not 0 <= id <= 0xFFFF:
        raise ValueError("id must be 0..65535")
    if type not in TYPES:
        raise ValueError(f"unsupported type {type}")
    header = struct.pack(">HHHHHH", id, 0x0100 if rd else 0, 1, 0, 0, 0)
    return header + encode_name(name) + struct.pack(">HH", TYPES[type], 1)


def _read_name(buf, start):
    """Return (name, offset just after the name as written at start)."""
    labels = []
    pos = start
    after = -1
    total = 1
    while True:
        if pos >= len(buf):
            raise MalformedMessage("name runs past the end")
        length = buf[pos]
        if length & 0xC0 == 0xC0:
            if pos + 1 >= len(buf):
                raise MalformedMessage("truncated pointer")
            target = ((length & 0x3F) << 8) | buf[pos + 1]
            # Pointing strictly backwards guarantees the walk terminates.
            if target >= pos:
                raise MalformedMessage("pointer does not point backwards")
            if after < 0:
                after = pos + 2
            pos = target
        elif length & 0xC0:
            raise MalformedMessage("reserved label type")
        elif length == 0:
            return ".".join(labels), (pos + 1 if after < 0 else after)
        else:
            if pos + 1 + length > len(buf):
                raise MalformedMessage("label runs past the end")
            total += length + 1
            if total > _MAX_NAME:
                raise MalformedMessage("name too long")
            labels.append(buf[pos + 1 : pos + 1 + length].decode("latin-1"))
            pos += 1 + length


def _need(buf, pos, n):
    if pos + n > len(buf):
        raise MalformedMessage("truncated")


def decode_response(buf):
    buf = bytes(buf)
    _need(buf, 0, 12)
    msg_id, flags, qd, an, _, _ = struct.unpack(">HHHHHH", buf[:12])
    out = {
        "id": msg_id,
        "qr": bool(flags & 0x8000),
        "opcode": (flags >> 11) & 0xF,
        "aa": bool(flags & 0x0400),
        "tc": bool(flags & 0x0200),
        "rd": bool(flags & 0x0100),
        "ra": bool(flags & 0x0080),
        "rcode": flags & 0xF,
        "questions": [],
        "answers": [],
    }
    pos = 12
    for _ in range(qd):
        name, nxt = _read_name(buf, pos)
        _need(buf, nxt, 4)
        (code,) = struct.unpack(">H", buf[nxt : nxt + 2])
        out["questions"].append({"name": name, "type": _TYPE_NAMES.get(code, code)})
        pos = nxt + 4
    for _ in range(an):
        name, nxt = _read_name(buf, pos)
        _need(buf, nxt, 10)
        code, _cls, ttl, rdlen = struct.unpack(">HHIH", buf[nxt : nxt + 10])
        start = nxt + 10
        _need(buf, start, rdlen)
        rdata = buf[start : start + rdlen]
        if code == 1:
            if rdlen != 4:
                raise MalformedMessage("A record must have 4 bytes")
            data = ".".join(str(b) for b in rdata)
        elif code == 28:
            if rdlen != 16:
                raise MalformedMessage("AAAA record must have 16 bytes")
            data = ":".join(rdata[i : i + 2].hex() for i in range(0, 16, 2))
        elif code == 5:
            data, end = _read_name(buf, start)
            if end > start + rdlen:
                raise MalformedMessage("CNAME runs past its rdata")
        else:
            data = rdata.hex()
        out["answers"].append({"name": name, "type": _TYPE_NAMES.get(code, code), "ttl": ttl, "data": data})
        pos = start + rdlen
    return out


def addresses_for(response, name, type="A"):
    def norm(s):
        return s.lower().removesuffix(".")

    current = norm(name)
    seen = set()
    while current not in seen:
        seen.add(current)
        alias = next((r for r in response["answers"] if r["type"] == "CNAME" and norm(r["name"]) == current), None)
        if alias is None:
            break
        current = norm(alias["data"])
    return [r["data"] for r in response["answers"] if r["type"] == type and norm(r["name"]) == current]


def resolve(port, name, type="A", id=None, host="127.0.0.1", timeout=2.0):
    if id is None:
        id = int.from_bytes(os.urandom(2), "big")
    query = build_query(id, name, type)
    now = time.monotonic
    deadline = now() + timeout
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
        sock.sendto(query, (host, port))
        while True:
            remaining = deadline - now()
            if remaining <= 0:
                raise TimeoutError(f"no response within {timeout} s")
            sock.settimeout(remaining)
            try:
                data, addr = sock.recvfrom(4096)
            except socket.timeout:
                raise TimeoutError(f"no response within {timeout} s") from None
            if addr != (host, port) or len(data) < 2 or int.from_bytes(data[:2], "big") != id:
                continue
            res = decode_response(data)
            if not res["qr"]:
                continue
            return res
