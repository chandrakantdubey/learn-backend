# Build a TCP SYN segment byte by byte (RFC 9293, section 3.1), print it, decode it and verify its checksum.
# The bytes are constructed here, not captured from a network.
import socket
import struct

SRC, DST = "127.0.0.1", "127.0.0.1"
SPORT, DPORT, ISN = 50000, 8080, 2846913317

# Options in the order Linux sends them on a SYN: MSS, SACK permitted, timestamps, NOP, window scale.
options = (
    struct.pack("!BBH", 2, 4, 65495)  # kind 2, length 4, MSS
    + struct.pack("!BB", 4, 2)  # kind 4, length 2, SACK permitted
    + struct.pack("!BBII", 8, 10, 1_000_000, 0)  # kind 8, length 10, TSval, TSecr
    + struct.pack("!B", 1)  # kind 1: NOP, padding so the next option is aligned
    + struct.pack("!BBB", 3, 3, 7)  # kind 3, length 3, shift 7
)
assert len(options) % 4 == 0
data_offset = (20 + len(options)) // 4  # header length in 32-bit words
SYN = 0x02


def checksum(data):
    if len(data) % 2:
        data += b"\0"
    total = sum(struct.unpack(f"!{len(data) // 2}H", data))
    while total >> 16:
        total = (total & 0xFFFF) + (total >> 16)
    return ~total & 0xFFFF


def build(checksum_value):
    return struct.pack("!HHIIBBHHH", SPORT, DPORT, ISN, 0, data_offset << 4, SYN, 65495, checksum_value, 0) + options


def pseudo_header(segment):  # the checksum also covers source and destination address, protocol 6 and the length
    return socket.inet_aton(SRC) + socket.inet_aton(DST) + struct.pack("!BBH", 0, 6, len(segment))


segment = build(0)
segment = build(checksum(pseudo_header(segment) + segment))
assert checksum(pseudo_header(segment) + segment) == 0  # a receiver verifies by summing everything again

for i in range(0, len(segment), 16):
    print(f"{i:04x}  " + " ".join(f"{b:02x}" for b in segment[i:i + 16]))

sport, dport, seq, ack, off_byte, flags, window, csum, urgent = struct.unpack("!HHIIBBHHH", segment[:20])
print(f"ports {sport} -> {dport}, seq {seq}, ack {ack}, header {(off_byte >> 4) * 4} bytes, "
      f"flags 0x{flags:02x}, window {window}, checksum 0x{csum:04x}, urgent {urgent}")
names, i, body = [], 20, segment[: (off_byte >> 4) * 4]
while i < len(body):
    kind = body[i]
    if kind == 1:
        names.append("NOP"); i += 1; continue
    length = body[i + 1]
    names.append({2: "MSS", 4: "SACK-permitted", 8: "timestamps", 3: "window-scale"}[kind] + f"({body[i + 2:i + length].hex() or '-'})")
    i += length
print("options:", ", ".join(names))

assert (sport, dport, seq, ack, flags, window) == (SPORT, DPORT, ISN, 0, SYN, 65495)
assert off_byte >> 4 == 10 and len(segment) == 40
assert segment[12] == 0xA0 and segment[13] == 0x02
assert names == ["MSS(ffd7)", "SACK-permitted(-)", "timestamps(000f424000000000)", "NOP", "window-scale(07)"]
print("ok")
