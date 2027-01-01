# TCP in depth

TCP turns an unreliable packet network into a reliable, ordered byte stream between two processes. Almost every backend protocol runs on it: HTTP/1.1 and HTTP/2, TLS, database wire protocols, Redis, SMTP, gRPC. A backend engineer meets TCP as `ECONNRESET` in a log, as a connection pool that stalls for 40 ms per request, as 60,000 sockets in `TIME_WAIT`, or as a `connect` that hangs for two minutes. Each of these has a specific mechanism behind it. This chapter explains the mechanisms and shows how to observe each one on a Linux machine.

All command output in this chapter comes from one machine: Linux 7.3.10 (Fedora), `iproute2` `ss`, loopback interface `lo` with MTU 65536, congestion control `cubic`. Output that is constructed or illustrative rather than captured is labeled as such. The specification is [RFC 9293](https://www.rfc-editor.org/rfc/rfc9293) (August 2022), which replaced RFC 793 and folds in the corrections and clarifications of thirty years. Section numbers below refer to it unless another RFC is named.

## A request that takes 40 ms too long

A client sends a request in two small writes, a 5-byte header and a 5-byte body, then waits for a 2-byte reply. The server answers as soon as it has all 10 bytes. Here is the round-trip time of five such exchanges over loopback, measured by the [`nagle-delayed-ack`](#nagle-and-delayed-acknowledgment) example below, first with Nagle's algorithm enabled (the default for a Python socket) and then with `TCP_NODELAY`:

```text
TCP_NODELAY off:   0.18  40.96  42.19  42.01  41.90 ms per round trip
TCP_NODELAY on :   0.13   0.05   0.04   0.05   0.05 ms per round trip
```

Nothing is lost and nothing is slow. The kernel is waiting on a timer. The first exchange is fast, every later one takes about 41 ms, and the same code with one socket option takes 0.05 ms, a factor of 800. The cause is two independent, individually reasonable TCP features that interact: Nagle's algorithm on the sender and delayed acknowledgments on the receiver. The section [Nagle and delayed acknowledgment](#nagle-and-delayed-acknowledgment) explains it. The rest of this chapter builds up the pieces in the order a connection uses them: the segment, the handshake, the states, closing, loss recovery, flow control and congestion control, and finally the operational problems (`TIME_WAIT`, dead peers, full accept queues).

## What TCP provides, and what it does not

TCP provides:

- A **byte stream**. The receiver reads the bytes in the order they were written. There are no message boundaries: two `write` calls can arrive as one `read`, and one `write` can arrive as several. Chapter 3 treats this in depth.
- **Reliability**. Every byte is acknowledged. The sender retransmits what is not acknowledged in time.
- **Ordering and duplicate suppression**, through sequence numbers.
- **Flow control**, so a fast sender cannot overrun a slow receiver.
- **Congestion control**, so a sender slows down when the network drops packets.
- **Full duplex**. The two directions are independent streams that close separately.

TCP does not provide:

- **Timing guarantees.** A lost packet is repaired by retransmission, which takes at least one round trip and often a timeout.
- **Liveness detection.** If the peer machine loses power or a middlebox forgets the connection, neither side is told. An idle connection can stay "established" for hours after its peer has gone.
- **Security.** Segments are plain text to anyone on the path. TLS (chapter 7) adds confidentiality and authentication on top.
- **Delivery to the application.** An acknowledged byte has reached the peer's kernel, not the peer's program. A crash between the two loses it.

The last point matters for design: a successful `write` means the local kernel accepted the bytes, and nothing more.

## The segment header

A TCP segment is a header followed by data, carried inside an IP packet. The header is 20 bytes plus options (RFC 9293, section 3.1). The fields, by byte offset:

```text
 Byte   Bits   Field                 Notes
 0-1    16     Source port
 2-3    16     Destination port
 4-7    32     Sequence number       number of the first data byte (or of the SYN or FIN)
 8-11   32     Acknowledgment number next sequence number expected, valid if ACK is set
 12     4      Data offset           header length in 32-bit words, 5 to 15 (20 to 60 bytes)
        4      Reserved              zero
 13     8      Flags                 CWR ECE URG ACK PSH RST SYN FIN (bit 7 to bit 0)
 14-15  16     Window                receive window in bytes, scaled by the window-scale option
 16-17  16     Checksum              over header, data and a pseudo-header of the IP addresses
 18-19  16     Urgent pointer        used only with URG, which modern code does not use
 20-..         Options               0 to 40 bytes, padded to a multiple of 4
```

The flags, from the high bit of byte 13 to the low bit:

| Flag | Bit value | Meaning |
|---|---|---|
| CWR | 0x80 | Congestion Window Reduced. The sender reacted to an ECN echo (RFC 3168). |
| ECE | 0x40 | ECN Echo. The receiver saw a congestion mark in the IP header. |
| URG | 0x20 | The urgent pointer is valid. Avoid it. |
| ACK | 0x10 | The acknowledgment number is valid. Set on every segment except the first SYN. |
| PSH | 0x08 | The sender asks the receiver to deliver buffered data now. |
| RST | 0x04 | Abort the connection. |
| SYN | 0x02 | Synchronize sequence numbers. Opens a connection. |
| FIN | 0x01 | The sender has no more data. Closes one direction. |

The options that matter in practice:

| Kind | Option | Where | Purpose |
|---|---|---|---|
| 2 | Maximum Segment Size | SYN only | Largest data payload the sender will accept. 1460 on a 1500-byte Ethernet MTU (1500 - 20 IP - 20 TCP). |
| 3 | Window Scale (RFC 7323) | SYN only | Shift count, 0 to 14. Multiplies the 16-bit window, allowing up to 1 GiB. |
| 4 | SACK Permitted (RFC 2018) | SYN only | The sender understands selective acknowledgments. |
| 5 | SACK | ACKs | Lists byte ranges received beyond a gap. |
| 8 | Timestamps (RFC 7323) | all | Measures round-trip time, and detects old duplicate segments (PAWS). |

The example below builds a SYN segment byte by byte, including the options Linux sends and the checksum, then decodes it. The bytes are constructed by the program, not captured from a network.

<!-- example:networking/02-tcp/segment-header.mjs -->
**Node.js** (`segment-header.mjs`)

```js
// Build a TCP SYN segment byte by byte (RFC 9293, section 3.1), print it, decode it and verify its checksum.
// The bytes are constructed here, not captured from a network.
import assert from 'node:assert/strict';

const SRC = [127, 0, 0, 1], DST = [127, 0, 0, 1];
const SPORT = 50000, DPORT = 8080, ISN = 2846913317;

// Options in the order Linux sends them on a SYN: MSS, SACK permitted, timestamps, NOP, window scale.
const options = Buffer.alloc(20);
options.writeUInt8(2, 0); options.writeUInt8(4, 1); options.writeUInt16BE(65495, 2); // kind 2, length 4, MSS
options.writeUInt8(4, 4); options.writeUInt8(2, 5); // kind 4, length 2, SACK permitted
options.writeUInt8(8, 6); options.writeUInt8(10, 7); options.writeUInt32BE(1_000_000, 8); options.writeUInt32BE(0, 12); // timestamps: TSval, TSecr
options.writeUInt8(1, 16); // kind 1: NOP, padding so the next option is aligned
options.writeUInt8(3, 17); options.writeUInt8(3, 18); options.writeUInt8(7, 19); // kind 3, length 3, shift 7
const dataOffset = (20 + options.length) / 4; // header length in 32-bit words
const SYN = 0x02;

function checksum(data) {
  let total = 0;
  for (let i = 0; i < data.length; i += 2) total += (data[i] << 8) | (data[i + 1] ?? 0);
  while (total >> 16) total = (total & 0xffff) + (total >> 16);
  return ~total & 0xffff;
}

function build(checksumValue) {
  const h = Buffer.alloc(20);
  h.writeUInt16BE(SPORT, 0); h.writeUInt16BE(DPORT, 2);
  h.writeUInt32BE(ISN, 4); h.writeUInt32BE(0, 8);
  h.writeUInt8(dataOffset << 4, 12); h.writeUInt8(SYN, 13);
  h.writeUInt16BE(65495, 14); h.writeUInt16BE(checksumValue, 16); h.writeUInt16BE(0, 18);
  return Buffer.concat([h, options]);
}

// The checksum also covers source and destination address, protocol 6 and the segment length.
const pseudoHeader = (segment) => Buffer.from([...SRC, ...DST, 0, 6, segment.length >> 8, segment.length & 0xff]);

let segment = build(0);
segment = build(checksum(Buffer.concat([pseudoHeader(segment), segment])));
assert.equal(checksum(Buffer.concat([pseudoHeader(segment), segment])), 0); // a receiver verifies by summing everything again

for (let i = 0; i < segment.length; i += 16) {
  console.log(`${i.toString(16).padStart(4, '0')}  ${[...segment.subarray(i, i + 16)].map((b) => b.toString(16).padStart(2, '0')).join(' ')}`);
}

const s = segment;
const hdrLen = (s[12] >> 4) * 4;
console.log(`ports ${s.readUInt16BE(0)} -> ${s.readUInt16BE(2)}, seq ${s.readUInt32BE(4)}, ack ${s.readUInt32BE(8)}, header ${hdrLen} bytes, ` +
  `flags 0x${s[13].toString(16).padStart(2, '0')}, window ${s.readUInt16BE(14)}, checksum 0x${s.readUInt16BE(16).toString(16).padStart(4, '0')}, urgent ${s.readUInt16BE(18)}`);
const kinds = { 2: 'MSS', 4: 'SACK-permitted', 8: 'timestamps', 3: 'window-scale' };
const names = [];
for (let i = 20; i < hdrLen;) {
  if (s[i] === 1) { names.push('NOP'); i += 1; continue; }
  const length = s[i + 1];
  names.push(`${kinds[s[i]]}(${s.subarray(i + 2, i + length).toString('hex') || '-'})`);
  i += length;
}
console.log('options:', names.join(', '));

assert.deepEqual([s.readUInt16BE(0), s.readUInt16BE(2), s.readUInt32BE(4), s.readUInt32BE(8), s[13], s.readUInt16BE(14)], [SPORT, DPORT, ISN, 0, SYN, 65495]);
assert.equal(hdrLen, 40);
assert.equal(s.length, 40);
assert.equal(s[12], 0xa0);
assert.deepEqual(names, ['MSS(ffd7)', 'SACK-permitted(-)', 'timestamps(000f424000000000)', 'NOP', 'window-scale(07)']);
console.log('ok');
```
<!-- /example:networking/02-tcp/segment-header.mjs -->
<!-- example:networking/02-tcp/segment-header.py -->
**Python** (`segment-header.py`)

```python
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
```
<!-- /example:networking/02-tcp/segment-header.py -->
<!-- example:networking/02-tcp/segment-header.go -->
**Go** (`segment-header.go`)

```go
// Build a TCP SYN segment byte by byte (RFC 9293, section 3.1), print it, decode it and verify its checksum.
// The bytes are constructed here, not captured from a network.
package main

import (
	"encoding/binary"
	"encoding/hex"
	"fmt"
	"log"
	"reflect"
	"strings"
)

const (
	sport, dport, isn = 50000, 8080, 2846913317
	syn               = 0x02
)

var (
	src = []byte{127, 0, 0, 1}
	dst = []byte{127, 0, 0, 1}
)

func checksum(data []byte) uint16 {
	if len(data)%2 == 1 {
		data = append(append([]byte{}, data...), 0)
	}
	var total uint32
	for i := 0; i < len(data); i += 2 {
		total += uint32(binary.BigEndian.Uint16(data[i:]))
	}
	for total>>16 != 0 {
		total = total&0xffff + total>>16
	}
	return ^uint16(total)
}

func build(csum uint16, options []byte) []byte {
	h := make([]byte, 20)
	binary.BigEndian.PutUint16(h[0:], sport)
	binary.BigEndian.PutUint16(h[2:], dport)
	binary.BigEndian.PutUint32(h[4:], isn)
	binary.BigEndian.PutUint32(h[8:], 0)
	h[12] = byte((20+len(options))/4) << 4 // data offset: header length in 32-bit words
	h[13] = syn
	binary.BigEndian.PutUint16(h[14:], 65495)
	binary.BigEndian.PutUint16(h[16:], csum)
	return append(h, options...)
}

// The checksum also covers source and destination address, protocol 6 and the segment length.
func pseudoHeader(segment []byte) []byte {
	p := append(append([]byte{}, src...), dst...)
	return append(p, 0, 6, byte(len(segment)>>8), byte(len(segment)))
}

func main() {
	// Options in the order Linux sends them on a SYN: MSS, SACK permitted, timestamps, NOP, window scale.
	options := []byte{2, 4, 0, 0, 4, 2, 8, 10, 0, 0, 0, 0, 0, 0, 0, 0, 1, 3, 3, 7}
	binary.BigEndian.PutUint16(options[2:], 65495)   // MSS
	binary.BigEndian.PutUint32(options[8:], 1000000) // TSval; TSecr (bytes 12 to 15) stays 0
	segment := build(0, options)
	segment = build(checksum(append(pseudoHeader(segment), segment...)), options)
	if checksum(append(pseudoHeader(segment), segment...)) != 0 { // a receiver verifies by summing everything again
		log.Fatal("checksum does not verify")
	}

	for i := 0; i < len(segment); i += 16 {
		var parts []string
		for _, b := range segment[i:min(i+16, len(segment))] {
			parts = append(parts, fmt.Sprintf("%02x", b))
		}
		fmt.Printf("%04x  %s\n", i, strings.Join(parts, " "))
	}

	hdrLen := int(segment[12]>>4) * 4
	fmt.Printf("ports %d -> %d, seq %d, ack %d, header %d bytes, flags 0x%02x, window %d, checksum 0x%04x, urgent %d\n",
		binary.BigEndian.Uint16(segment[0:]), binary.BigEndian.Uint16(segment[2:]), binary.BigEndian.Uint32(segment[4:]),
		binary.BigEndian.Uint32(segment[8:]), hdrLen, segment[13], binary.BigEndian.Uint16(segment[14:]),
		binary.BigEndian.Uint16(segment[16:]), binary.BigEndian.Uint16(segment[18:]))
	kinds := map[byte]string{2: "MSS", 4: "SACK-permitted", 8: "timestamps", 3: "window-scale"}
	var names []string
	for i := 20; i < hdrLen; {
		if segment[i] == 1 {
			names = append(names, "NOP")
			i++
			continue
		}
		length := int(segment[i+1])
		value := hex.EncodeToString(segment[i+2 : i+length])
		if value == "" {
			value = "-"
		}
		names = append(names, fmt.Sprintf("%s(%s)", kinds[segment[i]], value))
		i += length
	}
	fmt.Println("options:", strings.Join(names, ", "))

	want := []string{"MSS(ffd7)", "SACK-permitted(-)", "timestamps(000f424000000000)", "NOP", "window-scale(07)"}
	if !reflect.DeepEqual(names, want) || hdrLen != 40 || len(segment) != 40 || segment[12] != 0xa0 || segment[13] != syn ||
		binary.BigEndian.Uint32(segment[4:]) != isn || binary.BigEndian.Uint16(segment[0:]) != sport {
		log.Fatal("unexpected segment")
	}
	fmt.Println("ok")
}
```
<!-- /example:networking/02-tcp/segment-header.go -->

All three print the same output:

```text
0000  c3 50 1f 90 a9 b0 73 25 00 00 00 00 a0 02 ff d7
0010  0d fc 00 00 02 04 ff d7 04 02 08 0a 00 0f 42 40
0020  00 00 00 00 01 03 03 07
ports 50000 -> 8080, seq 2846913317, ack 0, header 40 bytes, flags 0x02, window 65495, checksum 0x0dfc, urgent 0
options: MSS(ffd7), SACK-permitted(-), timestamps(000f424000000000), NOP, window-scale(07)
```

Reading the dump with the table:

- `c3 50` is source port 50000. `1f 90` is destination port 8080.
- `a9 b0 73 25` is sequence number 2846913317. `00 00 00 00` is the acknowledgment number, zero because the ACK flag is not set on a first SYN.
- Byte 12 is `a0`. The high nibble `a` is 10, so the header is 10 words, 40 bytes. The 20 bytes of options are the difference.
- Byte 13 is `02`: only SYN is set.
- `ff d7` is the window, 65495. In a SYN the window is never scaled.
- `0d fc` is the checksum. The receiver verifies it by adding every 16-bit word of the pseudo-header (source address, destination address, protocol number 6, segment length), the header and the data. The ones' complement sum must come out as all ones. A segment with a bad checksum is dropped silently, and the sender retransmits it after a timeout.
- The options begin at byte 20: `02 04 ff d7` (kind 2, length 4, MSS 65495), `04 02` (SACK permitted), `08 0a` and eight bytes (timestamps: value 1,000,000, echo reply 0), `01` (a no-operation padding byte so the next option is 4-byte aligned), `03 03 07` (window scale, shift 7).

Because the window field is 16 bits, an unscaled window is at most 65,535 bytes. Window scaling, negotiated only in the SYN, multiplies it by 2^shift. Both sides must include the option in their SYN, or neither uses it.

## Sequence numbers and acknowledgments

TCP numbers bytes, not segments. The sequence number in a segment is the number of its first data byte. The acknowledgment number is the number of the next byte the receiver expects, so it acknowledges everything before it. This is a **cumulative acknowledgment**: `ACK=1001` means "I have every byte up to 1000".

Two rules complete the model:

- SYN and FIN each occupy one sequence number, even though they carry no data. That is why the acknowledgment of a SYN is the ISN plus 1.
- A segment that carries no data and no SYN or FIN (a pure ACK) does not consume a sequence number and is not itself acknowledged (RFC 9293, section 3.5). If it were, the two sides would acknowledge acknowledgments forever.

The first sequence number of a connection, the **initial sequence number** (ISN), is not zero. Each side picks it. RFC 9293, section 3.4.1 describes a clock-driven generator so that a new connection does not reuse numbers that old segments of a previous connection with the same addresses may still carry. Implementations add a keyed hash of the four-tuple (RFC 6528) so an attacker who is not on the path cannot guess the number and inject data or a reset. Wireshark and `tcpdump` print relative sequence numbers (starting at 0) by default. `tcpdump -S` prints the real ones.

The sequence space is 32 bits, 4,294,967,296 values. It wraps. At 10 Gbit/s, a full wrap takes 2^32 bytes * 8 / 10^10 bit/s = 3.4 seconds, much less than the 2-minute maximum lifetime a packet may have in the network. A delayed old segment could then carry a sequence number that is valid again. The timestamp option closes this hole: **PAWS** (Protection Against Wrapped Sequences, RFC 7323) rejects a segment whose timestamp is older than the last one accepted.

## The three-way handshake

Before any data flows, both sides agree on their initial sequence numbers and options. Each side sends a SYN carrying its ISN, and each acknowledges the other's (RFC 9293, section 3.5). Three segments do it, because the second segment is both the server's acknowledgment and its own SYN.

*Figure: the client and the server exchange SYN, SYN-ACK and ACK, and the server's accept call returns after the third segment.*

```mermaid
sequenceDiagram
    participant C as client
    participant S as server (LISTEN)
    Note over C: connect() called, state SYN_SENT
    C->>S: SYN seq=X
    Note over S: state SYN_RECEIVED
    S->>C: SYN+ACK seq=Y, ack=X+1
    Note over C: state ESTABLISHED, connect() returns
    C->>S: ACK seq=X+1, ack=Y+1
    Note over S: state ESTABLISHED, accept() can return
    C->>S: data seq=X+1
```

A capture of a connection to a local server looks like the following. **This trace is illustrative.** The kernel used for this chapter does not allow unprivileged packet capture, so the numbers are constructed to follow the rules above. Produce a real one with `sudo tcpdump -i lo -nn -S 'tcp port 8080'` while running any client against a server on port 8080. The format is `tcpdump`'s: `[S]` is SYN, `[S.]` is SYN+ACK, `[.]` is ACK, `[P.]` is PSH+ACK, `[F.]` is FIN+ACK.

```text
# illustrative, not captured
1  127.0.0.1.50000 > 127.0.0.1.8080: Flags [S],  seq 2846913317, win 65495, options [mss 65495,sackOK,TS val 1000000 ecr 0,nop,wscale 7], length 0
2  127.0.0.1.8080 > 127.0.0.1.50000: Flags [S.], seq 1067201655, ack 2846913318, win 65483, options [mss 65495,sackOK,TS val 1000000 ecr 1000000,nop,wscale 7], length 0
3  127.0.0.1.50000 > 127.0.0.1.8080: Flags [.],  ack 1067201656, win 512, length 0
4  127.0.0.1.50000 > 127.0.0.1.8080: Flags [P.], seq 2846913318:2846913323, ack 1067201656, win 512, length 5
5  127.0.0.1.8080 > 127.0.0.1.50000: Flags [.],  ack 2846913323, win 512, length 0
```

What to read in it:

- Line 1 is the SYN. The sequence number 2846913317 is the client's ISN. The SYN lists the options the client supports.
- Line 2 acknowledges `2846913317 + 1`, because the SYN consumed one number, and carries the server's own ISN.
- Line 3 acknowledges `1067201655 + 1`. Its sequence number is the client's next number, 2846913318. It carries no data.
- Line 4 sends 5 bytes. The range `2846913318:2846913323` is a half-open interval, so the next byte is 2846913323, and that is the acknowledgment in line 5.
- After the handshake, the window field is scaled by the negotiated shift, so `win 512` means 512 * 2^7 = 65,536 bytes.

### What the handshake costs

The client can send data with the third segment, but the first byte of the request cannot arrive before one round trip has passed, so every new connection pays one RTT before sending. Across a 50 ms path that is 50 ms, before TLS adds more (chapter 7). Connection reuse (pools, HTTP keep-alive) exists to avoid this cost. TCP Fast Open (RFC 7413) puts data in the SYN for repeat connections, but middleboxes and operating systems support it unevenly, and few backends rely on it.

### The three outcomes of connect

From the client's point of view a `connect` ends in one of three ways:

| Outcome | What happened on the wire | What the program sees | Time |
|---|---|---|---|
| Success | SYN-ACK arrives | `connect` returns | 1 RTT |
| Refused | The host answers the SYN with RST | `ECONNREFUSED` | 1 RTT |
| Timeout | Nothing answers the SYN | `ETIMEDOUT` | Minutes: the SYN is retransmitted with doubling intervals (1 s, 2 s, 4 s ...) |

"Refused" means a host is there and no program is listening on the port. The real output of a client against a port nobody listens on:

```text
$ nc -v -w1 127.0.0.1 1
Ncat: Version 7.92 ( https://nmap.org/ncat )
Ncat: Connection refused.
```

"Timeout" usually means a firewall that drops packets instead of rejecting them, a wrong address, or a host that is down. `net.ipv4.tcp_syn_retries` is 6 on this kernel. The kernel documentation gives a final timeout of 131 seconds for the current default. The exact number depends on the kernel version, so set an application-level connect timeout (5 seconds is a common choice for a service in the same region) and do not rely on the kernel's.

## The state machine

Each end of a connection is in one of eleven states, and every segment sent or received moves it along the diagram in RFC 9293, section 3.3.2 (Figure 5).

*Figure: the TCP state machine, following RFC 9293 Figure 5, without simultaneous open and close.*

```mermaid
stateDiagram-v2
    [*] --> CLOSED
    CLOSED --> LISTEN: passive open (listen)
    CLOSED --> SYN_SENT: active open (connect), send SYN
    LISTEN --> SYN_RECEIVED: receive SYN, send SYN+ACK
    SYN_SENT --> ESTABLISHED: receive SYN+ACK, send ACK
    SYN_RECEIVED --> ESTABLISHED: receive ACK
    ESTABLISHED --> FIN_WAIT_1: close, send FIN
    ESTABLISHED --> CLOSE_WAIT: receive FIN, send ACK
    FIN_WAIT_1 --> FIN_WAIT_2: receive ACK of FIN
    FIN_WAIT_2 --> TIME_WAIT: receive FIN, send ACK
    CLOSE_WAIT --> LAST_ACK: close, send FIN
    LAST_ACK --> CLOSED: receive ACK of FIN
    TIME_WAIT --> CLOSED: 2 MSL timeout
```

The diagram leaves out three transitions to stay readable: `SYN_SENT` to `SYN_RECEIVED` (simultaneous open), `FIN_WAIT_1` to `CLOSING` to `TIME_WAIT` (simultaneous close, RFC 9293 Figure 13), and `FIN_WAIT_1` straight to `TIME_WAIT` when the ACK and the peer's FIN arrive together.

What each state means, and what it looks like when many sockets sit in it:

| State (`ss` name) | Meaning | Many sockets in this state usually mean |
|---|---|---|
| `LISTEN` | A server socket waits for connections. | Normal. One per listener. |
| `SYN-SENT` | The client sent SYN and waits for SYN-ACK. | The server or a firewall drops SYNs, or the accept queue is full (see below). |
| `SYN-RECV` | The server received SYN, sent SYN-ACK, and waits for the final ACK. | A SYN flood, or clients that cannot complete the handshake. |
| `ESTAB` | Data flows both ways. | Normal. A leak if the count grows without load. |
| `FIN-WAIT-1` | This side sent FIN and waits for the ACK. | Peer unreachable: the FIN is being retransmitted. |
| `FIN-WAIT-2` | The FIN was acknowledged. This side waits for the peer's FIN. | The peer keeps its side open (a half-close, or a peer that never calls `close`). |
| `CLOSE-WAIT` | The peer sent FIN. This side has not closed yet. | A bug here: the application does not close sockets after the peer hung up. |
| `LAST-ACK` | This side sent its FIN after `CLOSE-WAIT` and waits for the final ACK. | Transient. |
| `CLOSING` | Both sides sent FIN at once. | Rare, transient. |
| `TIME-WAIT` | Closed cleanly, waiting out 2 MSL. | Many short connections, closed by this side. Usually harmless. |

Naming differs between tools. The RFC and `ss` write `FIN-WAIT-2`, `/proc/net/tcp` and `netstat` write `FIN_WAIT2`, and Wireshark and `lsof` write `FIN_WAIT_2`. In this chapter the diagram uses underscores because Mermaid requires them, and `ss` output keeps its own spelling.

### Watching the states

Most states last microseconds and cannot be observed on a healthy system, but a program can hold a connection in a state long enough to look. The example below does that. It opens a listener, connects, half-closes from the client, then closes the server side, and after each step reads the kernel's socket table in `/proc/net/tcp` (the table `ss` reads too, on Linux). It asserts the state the RFC predicts. On systems without `/proc/net/tcp` it skips the state assertions.

<!-- example:networking/02-tcp/handshake-states.mjs -->
**Node.js** (`handshake-states.mjs`)

```js
// Walk one connection through LISTEN, ESTABLISHED, FIN_WAIT2, CLOSE_WAIT and TIME_WAIT
// and read each state from the kernel's table in /proc/net/tcp (Linux only).
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import net from 'node:net';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';

const NAMES = { '01': 'ESTABLISHED', '02': 'SYN_SENT', '03': 'SYN_RECV', '04': 'FIN_WAIT1', '05': 'FIN_WAIT2',
  '06': 'TIME_WAIT', '07': 'CLOSE', '08': 'CLOSE_WAIT', '09': 'LAST_ACK', '0A': 'LISTEN', '0B': 'CLOSING' };
const HAVE_PROC = existsSync('/proc/net/tcp');

// State of the socket with this local and remote port, or null if the kernel has no such row.
function state(local, remote) {
  for (const line of readFileSync('/proc/net/tcp', 'utf8').split('\n').slice(1)) {
    const cols = line.trim().split(/\s+/);
    if (cols.length < 4) continue;
    if (parseInt(cols[1].split(':')[1], 16) === local && parseInt(cols[2].split(':')[1], 16) === remote) return NAMES[cols[3]];
  }
  return null;
}

async function expectState(local, remote, want) {
  if (!HAVE_PROC) return;
  for (let i = 0; i < 200 && state(local, remote) !== want; i++) await sleep(5); // absorbs scheduling noise
  const got = state(local, remote);
  console.log(`  ${String(local).padStart(5)} -> ${String(remote).padEnd(5)} ${got ?? 'no socket'}`);
  assert.equal(got, want);
}

const accepted = Promise.withResolvers();
const server = net.createServer({ allowHalfOpen: true }, (c) => accepted.resolve(c)); // keep our side open after the peer's FIN
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const sport = server.address().port;
console.log('listening');
await expectState(sport, 0, 'LISTEN');

const client = net.connect({ port: sport, host: '127.0.0.1', allowHalfOpen: true });
await once(client, 'connect');
const conn = await accepted.promise;
const cport = client.localPort;
console.log('connected');
await expectState(cport, sport, 'ESTABLISHED');
await expectState(sport, cport, 'ESTABLISHED');

client.end(); // client sends FIN
conn.resume();
await once(conn, 'end'); // the server reads end of stream
console.log('client sent FIN, server has not closed');
await expectState(cport, sport, 'FIN_WAIT2');
await expectState(sport, cport, 'CLOSE_WAIT');

conn.end(); // server sends FIN
await once(conn, 'close');
client.resume();
console.log('server sent FIN');
await expectState(cport, sport, 'TIME_WAIT'); // the side that closed first keeps the state
await expectState(sport, cport, null); // the server's socket is gone
client.destroy();
server.close();
console.log('ok');
```
<!-- /example:networking/02-tcp/handshake-states.mjs -->
<!-- example:networking/02-tcp/handshake-states.py -->
**Python** (`handshake-states.py`)

```python
# Walk one connection through LISTEN, ESTABLISHED, FIN_WAIT2, CLOSE_WAIT and TIME_WAIT
# and read each state from the kernel's table in /proc/net/tcp (Linux only).
import os
import socket
import time

NAMES = {"01": "ESTABLISHED", "02": "SYN_SENT", "03": "SYN_RECV", "04": "FIN_WAIT1", "05": "FIN_WAIT2",
         "06": "TIME_WAIT", "07": "CLOSE", "08": "CLOSE_WAIT", "09": "LAST_ACK", "0A": "LISTEN", "0B": "CLOSING"}
HAVE_PROC = os.path.exists("/proc/net/tcp")


def state(local, remote):
    """State of the socket with this local and remote port, or None if the kernel has no such row."""
    with open("/proc/net/tcp") as f:
        for line in f.read().splitlines()[1:]:
            cols = line.split()
            if int(cols[1].split(":")[1], 16) == local and int(cols[2].split(":")[1], 16) == remote:
                return NAMES[cols[3]]
    return None


def expect(local, remote, want):
    if not HAVE_PROC:
        return
    for _ in range(200):  # state changes are immediate on loopback, the loop only absorbs scheduling noise
        if state(local, remote) == want:
            break
        time.sleep(0.005)
    got = state(local, remote)
    print(f"  {local:>5} -> {remote:<5} {got or 'no socket'}")
    assert got == want, f"expected {want}, got {got}"


server = socket.socket()
server.bind(("127.0.0.1", 0))
server.listen()
sport = server.getsockname()[1]
print("listening")
expect(sport, 0, "LISTEN")

client = socket.create_connection(server.getsockname())
cport = client.getsockname()[1]
conn, _ = server.accept()
print("connected")
expect(cport, sport, "ESTABLISHED")
expect(sport, cport, "ESTABLISHED")

client.shutdown(socket.SHUT_WR)  # client sends FIN
assert conn.recv(10) == b""  # the server reads end of stream
print("client sent FIN, server has not closed")
expect(cport, sport, "FIN_WAIT2")
expect(sport, cport, "CLOSE_WAIT")

conn.close()  # server sends FIN
print("server sent FIN")
expect(cport, sport, "TIME_WAIT")  # the side that closed first keeps the state
expect(sport, cport, None)  # the server's socket is gone
client.close()
server.close()
print("ok")
```
<!-- /example:networking/02-tcp/handshake-states.py -->
<!-- example:networking/02-tcp/handshake-states.go -->
**Go** (`handshake-states.go`)

```go
// Walk one connection through LISTEN, ESTABLISHED, FIN_WAIT2, CLOSE_WAIT and TIME_WAIT
// and read each state from the kernel's table in /proc/net/tcp (Linux only).
package main

import (
	"fmt"
	"io"
	"log"
	"net"
	"os"
	"strconv"
	"strings"
	"time"
)

var names = map[string]string{"01": "ESTABLISHED", "02": "SYN_SENT", "03": "SYN_RECV", "04": "FIN_WAIT1", "05": "FIN_WAIT2",
	"06": "TIME_WAIT", "07": "CLOSE", "08": "CLOSE_WAIT", "09": "LAST_ACK", "0A": "LISTEN", "0B": "CLOSING"}

func port(hostPort string) int {
	p, _ := strconv.ParseInt(hostPort[strings.Index(hostPort, ":")+1:], 16, 32)
	return int(p)
}

// state returns the state of the socket with this local and remote port, or "no socket".
func state(local, remote int) string {
	data, err := os.ReadFile("/proc/net/tcp")
	if err != nil {
		log.Fatal(err)
	}
	for _, line := range strings.Split(string(data), "\n")[1:] {
		cols := strings.Fields(line)
		if len(cols) >= 4 && port(cols[1]) == local && port(cols[2]) == remote {
			return names[cols[3]]
		}
	}
	return "no socket"
}

func expect(local, remote int, want string) {
	if _, err := os.Stat("/proc/net/tcp"); err != nil {
		return
	}
	for i := 0; i < 200 && state(local, remote) != want; i++ {
		time.Sleep(5 * time.Millisecond) // state changes are immediate on loopback, this absorbs scheduling noise
	}
	got := state(local, remote)
	fmt.Printf("  %5d -> %-5d %s\n", local, remote, got)
	if got != want {
		log.Fatalf("expected %s, got %s", want, got)
	}
}

func main() {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		log.Fatal(err)
	}
	defer ln.Close()
	sport := ln.Addr().(*net.TCPAddr).Port
	fmt.Println("listening")
	expect(sport, 0, "LISTEN")

	client, err := net.Dial("tcp", ln.Addr().String())
	if err != nil {
		log.Fatal(err)
	}
	defer client.Close()
	cport := client.LocalAddr().(*net.TCPAddr).Port
	conn, err := ln.Accept()
	if err != nil {
		log.Fatal(err)
	}
	fmt.Println("connected")
	expect(cport, sport, "ESTABLISHED")
	expect(sport, cport, "ESTABLISHED")

	client.(*net.TCPConn).CloseWrite() // client sends FIN
	if n, err := conn.Read(make([]byte, 10)); n != 0 || err != io.EOF {
		log.Fatalf("expected end of stream, got %d %v", n, err)
	}
	fmt.Println("client sent FIN, server has not closed")
	expect(cport, sport, "FIN_WAIT2")
	expect(sport, cport, "CLOSE_WAIT")

	conn.Close() // server sends FIN
	fmt.Println("server sent FIN")
	expect(cport, sport, "TIME_WAIT") // the side that closed first keeps the state
	expect(sport, cport, "no socket") // the server's socket is gone
	fmt.Println("ok")
}
```
<!-- /example:networking/02-tcp/handshake-states.go -->

Output of the Python version (ports vary per run):

```text
listening
  34133 -> 0     LISTEN
connected
  54300 -> 34133 ESTABLISHED
  34133 -> 54300 ESTABLISHED
client sent FIN, server has not closed
  54300 -> 34133 FIN_WAIT2
  34133 -> 54300 CLOSE_WAIT
server sent FIN
  54300 -> 34133 TIME_WAIT
  34133 -> 54300 no socket
ok
```

Each pair of numbers is `local port -> remote port`. The client (port 54300) ends in `TIME_WAIT` because it closed first, and the server's socket is gone as soon as its FIN is acknowledged. The same moments seen through `ss -tan`, filtered to the server's port, from a separate run:

```text
$ ss -tan '( sport = :57885 or dport = :57885 )'
State  Recv-Q Send-Q Local Address:Port  Peer Address:Port
LISTEN 0      128        127.0.0.1:57885      0.0.0.0:*
ESTAB  0      0          127.0.0.1:56692    127.0.0.1:57885
ESTAB  0      0          127.0.0.1:57885    127.0.0.1:56692

# after the client called shutdown(SHUT_WR)
State      Recv-Q Send-Q Local Address:Port  Peer Address:Port
LISTEN     0      128        127.0.0.1:57885      0.0.0.0:*
FIN-WAIT-2 0      0          127.0.0.1:56692    127.0.0.1:57885
CLOSE-WAIT 0      0          127.0.0.1:57885    127.0.0.1:56692

# after the server closed its side, with -o to show timers
$ ss -tano '( sport = :57885 or dport = :57885 )'
State     Recv-Q Send-Q Local Address:Port  Peer Address:Port
LISTEN    0      128        127.0.0.1:57885      0.0.0.0:*
TIME-WAIT 0      0          127.0.0.1:56692    127.0.0.1:57885 timer:(timewait,59sec,0)
```

Two details: a `TIME-WAIT` socket carries a timer, and it is the client's socket (port 56692) that holds it.

## Closing a connection

### The four-segment close

Closing is two independent one-way shutdowns. Each side sends a FIN when it has no more data, and each FIN is acknowledged separately (RFC 9293, section 3.6). The normal sequence is four segments:

*Figure: the side that calls close first sends FIN and later waits in TIME_WAIT, the other side passes through CLOSE_WAIT and LAST_ACK.*

```mermaid
sequenceDiagram
    participant A as active closer
    participant P as passive closer
    A->>P: FIN
    Note over A: FIN_WAIT_1
    P->>A: ACK
    Note over A: FIN_WAIT_2
    Note over P: CLOSE_WAIT, application still has to call close
    P->>A: FIN
    Note over P: LAST_ACK
    A->>P: ACK
    Note over A: TIME_WAIT for 2 MSL
    Note over P: CLOSED
```

Between the first ACK and the second FIN the passive side decides when to close. The state `CLOSE-WAIT` lasts as long as the application waits. A program that reads end of stream (a `read` returning 0 bytes, Node's `end` event, Go's `io.EOF`) and then does not close the socket stays in `CLOSE-WAIT` until the process exits. TCP does not time it out, so `CLOSE-WAIT` sockets are always an application leak.

### Half-close

Because the directions are independent, one side can say "I am done sending" and keep reading. This is a **half-close**. RFC 9293, section 3.6 says so directly: the user who closes "may continue to RECEIVE until the TCP receiver is told that the remote peer has CLOSED also", and section 3.6.1 describes the half-closed state explicitly. The system calls are `shutdown(fd, SHUT_WR)` in C and Python, `socket.end()` in Node.js (which sends FIN but leaves the socket readable), and `CloseWrite()` on `*net.TCPConn` in Go.

Half-close is how a protocol without length framing marks the end of a request: the client sends everything, shuts down its write side, and the server reads until end of stream, then replies. It is also how `nc` and many shell pipelines work.

The example sends a request in two writes, half-closes, and reads the reply. The server cannot send the reply until it sees the client's FIN, so the assertions show that the reply arrived after end of stream and that the client could still read after shutting down its write side.

<!-- example:networking/02-tcp/half-close.mjs -->
**Node.js** (`half-close.mjs`)

```js
// Half-close: the client shuts down its write side (sends FIN) and keeps reading.
// The server cannot know the request is complete until it sees end of stream,
// so the reply can only be sent after the FIN.
import assert from 'node:assert/strict';
import net from 'node:net';
import { once } from 'node:events';

const serverSaw = [];
// allowHalfOpen: after the peer's FIN, keep our side writable. The default is to end it automatically.
const server = net.createServer({ allowHalfOpen: true }, (conn) => {
  const chunks = [];
  conn.on('data', (c) => chunks.push(c));
  conn.on('end', () => { // the peer's FIN arrived
    const data = Buffer.concat(chunks);
    serverSaw.push(data.toString());
    conn.end(`${data.toString().split(/\s+/).length} words, ${data.length} bytes\n`); // our direction is still open
  });
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');

const client = net.connect({ port: server.address().port, host: '127.0.0.1' });
await once(client, 'connect');
client.write('alpha beta\n');
client.end('gamma'); // data, then FIN: "I have nothing more to send"

const chunks = [];
for await (const c of client) chunks.push(c); // read until the server closes too
const reply = Buffer.concat(chunks).toString();
server.close();

console.log('server received:', JSON.stringify(serverSaw[0]));
console.log('client received:', JSON.stringify(reply));
assert.deepEqual(serverSaw, ['alpha beta\ngamma']);
assert.equal(reply, '3 words, 16 bytes\n');
console.log('ok');
```
<!-- /example:networking/02-tcp/half-close.mjs -->
<!-- example:networking/02-tcp/half-close.py -->
**Python** (`half-close.py`)

```python
# Half-close: the client shuts down its write side (sends FIN) and keeps reading.
# The server cannot know the request is complete until it sees end of stream,
# so the reply can only be sent after the FIN.
import socket
import threading

server = socket.socket()
server.bind(("127.0.0.1", 0))
server.listen()
server_saw = []


def serve():
    conn, _ = server.accept()
    with conn:
        data = b""
        while chunk := conn.recv(4096):  # returns b"" when the peer's FIN arrives
            data += chunk
        server_saw.append(data)
        conn.sendall(f"{len(data.split())} words, {len(data)} bytes\n".encode())  # our direction is still open


thread = threading.Thread(target=serve)
thread.start()

client = socket.create_connection(server.getsockname())
client.sendall(b"alpha beta\n")
client.sendall(b"gamma")
client.shutdown(socket.SHUT_WR)  # FIN: "I have nothing more to send"

reply = b""
while chunk := client.recv(4096):  # read until the server closes too
    reply += chunk
client.close()
thread.join()
server.close()

print("server received:", server_saw[0])
print("client received:", reply)
assert server_saw == [b"alpha beta\ngamma"]
assert reply == b"3 words, 16 bytes\n"
print("ok")
```
<!-- /example:networking/02-tcp/half-close.py -->
<!-- example:networking/02-tcp/half-close.go -->
**Go** (`half-close.go`)

```go
// Half-close: the client shuts down its write side (sends FIN) and keeps reading.
// The server cannot know the request is complete until it sees end of stream,
// so the reply can only be sent after the FIN.
package main

import (
	"fmt"
	"io"
	"log"
	"net"
	"strings"
)

func main() {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		log.Fatal(err)
	}
	defer ln.Close()

	sawCh := make(chan string, 1)
	go func() {
		conn, err := ln.Accept()
		if err != nil {
			log.Fatal(err)
		}
		defer conn.Close()
		data, err := io.ReadAll(conn) // returns at the peer's FIN
		if err != nil {
			log.Fatal(err)
		}
		sawCh <- string(data)
		fmt.Fprintf(conn, "%d words, %d bytes\n", len(strings.Fields(string(data))), len(data)) // our direction is still open
	}()

	client, err := net.Dial("tcp", ln.Addr().String())
	if err != nil {
		log.Fatal(err)
	}
	defer client.Close()
	fmt.Fprint(client, "alpha beta\n")
	fmt.Fprint(client, "gamma")
	client.(*net.TCPConn).CloseWrite() // FIN: "I have nothing more to send"

	reply, err := io.ReadAll(client) // read until the server closes too
	if err != nil {
		log.Fatal(err)
	}
	saw := <-sawCh
	fmt.Printf("server received: %q\nclient received: %q\n", saw, reply)
	if saw != "alpha beta\ngamma" || string(reply) != "3 words, 16 bytes\n" {
		log.Fatal("unexpected exchange")
	}
	fmt.Println("ok")
}
```
<!-- /example:networking/02-tcp/half-close.go -->

```text
server received: "alpha beta\ngamma"
client received: "3 words, 16 bytes\n"
ok
```

The languages differ in defaults:

- **Node.js** closes the other direction automatically. When a `net.Socket` receives FIN, it calls `end()` itself, unless the server or socket is created with `allowHalfOpen: true`. The example needs that option on the server, or the server's reply would be lost.
- **Go** has no automatic behavior. `Close()` ends both directions at once, so a Go program that wants to half-close calls `CloseWrite()`. `io.ReadAll(conn)` returns at the peer's FIN.
- **Python** reads `b""` at the peer's FIN and nothing else happens. Python never closes for you.

Calling `close` (not `shutdown`) while data is still arriving is different: the socket descriptor goes away, so the kernel can no longer deliver incoming data to anyone. Linux answers data that arrives after `close` with a reset. That is the next topic.

## RST: the abort

A FIN says "I am finished, and all my data is delivered". A **RST** (reset) says "this connection does not exist or is abandoned, discard everything". It carries no data, it is not acknowledged, and it is not retransmitted. The receiver drops the connection immediately and discards data it had not yet read.

RFC 9293, section 3.5.2 states the general rule: a reset is sent "whenever a segment arrives that apparently is not intended for the current connection". In practice these are the cases:

| Situation | Who sends the RST | What the peer's program sees |
|---|---|---|
| SYN to a port with no listener | The destination host | `connect` fails with `ECONNREFUSED` |
| Data for a connection the host does not know (it restarted, or a middlebox expired it) | The host that does not know the connection | `ECONNRESET` on the next `read`, `EPIPE` or `ECONNRESET` on `write` |
| `close` while the receive buffer still holds unread data | The closing host, immediately | `ECONNRESET` (RFC 9293, section 3.6.1, SHLD-3) |
| `close` with `SO_LINGER` set to on, timeout 0 | The closing host, immediately, discarding unsent data | `ECONNRESET` |
| Accept queue full with `tcp_abort_on_overflow=1` | The listening host | `ECONNRESET` or `ECONNREFUSED`, depending on the handshake stage |
| Connection aborted by the application or a proxy that lost state | Whoever aborts | `ECONNRESET` |

A host that receives a RST checks that it is plausible before obeying it, because an attacker could otherwise kill connections with forged packets. RFC 5961 (section 3), which RFC 9293 refers to in sections 3.10.7.3 and 3.10.7.4, requires the RST's sequence number to equal the next expected number exactly. A RST that is only inside the window triggers a "challenge ACK" instead, and the real peer answers it with a correct RST.

### Seeing FIN and RST from the program

The example makes a server end a connection in three ways and reports what the client's `read` returns. The outcomes are deterministic on Linux loopback, so it asserts them:

| Server action | Segment sent | Client sees |
|---|---|---|
| Read everything, then `close` | FIN | end of stream (`EOF`) |
| `SO_LINGER {on, 0}` then `close` | RST | `ECONNRESET` |
| `close` with client bytes unread in the receive buffer | RST | `ECONNRESET` |

<!-- example:networking/02-tcp/rst-vs-fin.mjs -->
**Node.js** (`rst-vs-fin.mjs`)

```js
// Three ways for a server to end a connection, and what the client sees:
//   fin     close after reading everything: FIN, the client reads end of stream
//   linger0 close with SO_LINGER {on, 0 s}: RST, the client gets ECONNRESET
//   unread  close while received data is unread: the kernel sends RST
import assert from 'node:assert/strict';
import net from 'node:net';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';

async function scenario(kind) {
  // pauseOnConnect: Node does not read from the socket, so the client's bytes stay in the kernel's receive buffer
  const server = net.createServer({ pauseOnConnect: kind === 'unread' }, async (conn) => {
    conn.on('error', () => {});
    if (kind === 'unread') { await sleep(50); conn.destroy(); return; } // close with unread data
    conn.once('data', (d) => {
      assert.equal(d.toString(), 'hello');
      if (kind === 'linger0') conn.resetAndDestroy(); // SO_LINGER {on, 0} then close
      else conn.end();
    });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const client = net.connect({ port: server.address().port, host: '127.0.0.1' });
  await once(client, 'connect');
  client.write('hello');
  const outcome = await new Promise((resolve) => {
    client.on('error', (e) => resolve(e.code));
    client.on('end', () => resolve('EOF'));
    client.resume();
  });
  client.destroy();
  server.close();
  return outcome;
}

const results = {};
for (const kind of ['fin', 'linger0', 'unread']) results[kind] = await scenario(kind);
for (const [kind, outcome] of Object.entries(results)) console.log(`${kind.padEnd(8)} -> client read: ${outcome}`);
assert.deepEqual(results, { fin: 'EOF', linger0: 'ECONNRESET', unread: 'ECONNRESET' });
console.log('ok');
```
<!-- /example:networking/02-tcp/rst-vs-fin.mjs -->
<!-- example:networking/02-tcp/rst-vs-fin.py -->
**Python** (`rst-vs-fin.py`)

```python
# Three ways for a server to end a connection, and what the client sees:
#   fin     close after reading everything: FIN, the client reads end of stream
#   linger0 close with SO_LINGER {on, 0 s}: RST, the client gets ECONNRESET
#   unread  close while received data is unread: the kernel sends RST
import socket
import struct
import threading
import time


def scenario(kind):
    server = socket.socket()
    server.bind(("127.0.0.1", 0))
    server.listen()

    def serve():
        conn, _ = server.accept()
        if kind == "unread":
            time.sleep(0.05)  # the client's bytes are in our receive buffer, and we never read them
        else:
            assert conn.recv(100) == b"hello"
        if kind == "linger0":
            conn.setsockopt(socket.SOL_SOCKET, socket.SO_LINGER, struct.pack("ii", 1, 0))  # discard and reset on close
        conn.close()

    thread = threading.Thread(target=serve)
    thread.start()
    client = socket.create_connection(server.getsockname())
    client.sendall(b"hello")
    try:
        outcome = "EOF" if client.recv(100) == b"" else "data"
    except ConnectionResetError:
        outcome = "ECONNRESET"
    thread.join()
    client.close()
    server.close()
    return outcome


results = {kind: scenario(kind) for kind in ("fin", "linger0", "unread")}
for kind, outcome in results.items():
    print(f"{kind:8} -> client read: {outcome}")
assert results == {"fin": "EOF", "linger0": "ECONNRESET", "unread": "ECONNRESET"}
print("ok")
```
<!-- /example:networking/02-tcp/rst-vs-fin.py -->
<!-- example:networking/02-tcp/rst-vs-fin.go -->
**Go** (`rst-vs-fin.go`)

```go
// Three ways for a server to end a connection, and what the client sees:
//
//	fin     close after reading everything: FIN, the client reads end of stream
//	linger0 close with SO_LINGER {on, 0 s}: RST, the client gets ECONNRESET
//	unread  close while received data is unread: the kernel sends RST
package main

import (
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"syscall"
	"time"
)

func scenario(kind string) string {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		log.Fatal(err)
	}
	defer ln.Close()
	done := make(chan struct{})
	go func() {
		defer close(done)
		conn, err := ln.Accept()
		if err != nil {
			log.Fatal(err)
		}
		if kind == "unread" {
			time.Sleep(50 * time.Millisecond) // the client's bytes are in our receive buffer, and we never read them
		} else {
			buf := make([]byte, 5)
			if _, err := io.ReadFull(conn, buf); err != nil || string(buf) != "hello" {
				log.Fatal("server read failed: ", err)
			}
		}
		if kind == "linger0" {
			conn.(*net.TCPConn).SetLinger(0) // discard unsent data and reset on close
		}
		conn.Close()
	}()
	client, err := net.Dial("tcp", ln.Addr().String())
	if err != nil {
		log.Fatal(err)
	}
	defer client.Close()
	client.Write([]byte("hello"))
	_, err = client.Read(make([]byte, 100))
	<-done
	switch {
	case err == io.EOF:
		return "EOF"
	case errors.Is(err, syscall.ECONNRESET):
		return "ECONNRESET"
	default:
		return fmt.Sprint("other: ", err)
	}
}

func main() {
	results := map[string]string{}
	for _, kind := range []string{"fin", "linger0", "unread"} {
		results[kind] = scenario(kind)
		fmt.Printf("%-8s -> client read: %s\n", kind, results[kind])
	}
	if results["fin"] != "EOF" || results["linger0"] != "ECONNRESET" || results["unread"] != "ECONNRESET" {
		log.Fatalf("unexpected results: %v", results)
	}
	fmt.Println("ok")
}
```
<!-- /example:networking/02-tcp/rst-vs-fin.go -->

```text
fin      -> client read: EOF
linger0  -> client read: ECONNRESET
unread   -> client read: ECONNRESET
ok
```

The lesson for backends is the third row. A server that rejects a request early (for example with `413 Payload Too Large`) and closes the socket while the client is still uploading the body causes a reset. The client may then never read the response, because the reset discards the data it had already received but not yet read. The fix is to read and discard the remaining body, or to half-close the write side (`shutdown(SHUT_WR)`), wait for the client's FIN, and only then close. This is the "lingering close" that Apache and nginx implement.

Language differences:

- **Node.js** has no `setsockopt`. `socket.resetAndDestroy()` (Node.js 18.3 and later) closes with a RST, which is the `SO_LINGER {on, 0}` case. `destroy()` is a plain `close`.
- **Go** uses `conn.(*net.TCPConn).SetLinger(0)` before `Close()`.
- **Python** packs a `struct linger`: `setsockopt(SOL_SOCKET, SO_LINGER, struct.pack("ii", 1, 0))`.

Setting `SO_LINGER` to 0 is a deliberate abort. It skips `TIME_WAIT` on the closing side, but it also discards unsent data and the peer sees an error instead of a clean end, so use it only for connections you mean to abandon.

### What the errors mean

| Error | Meaning | Typical cause |
|---|---|---|
| `ECONNREFUSED` | The host answered the SYN with RST. | No listener on the port, wrong port, service not started yet. |
| `ECONNRESET` | A RST arrived on an established connection. | The peer crashed or aborted, a load balancer dropped an idle connection, unread data at `close`. |
| `EPIPE` | A write on a connection the peer already closed or reset. | Writing to a closed connection. The first write after the peer's FIN usually succeeds and provokes the RST. The second fails. |
| `ETIMEDOUT` | Retransmissions gave up. | Peer unreachable, cable or route gone. Takes minutes. |
| `EADDRNOTAVAIL` | No free local port for this destination. | Port exhaustion, see `TIME_WAIT` below. |

## Reliability: acknowledgment and retransmission

The receiver acknowledges data it has received in order. The sender keeps every unacknowledged segment in memory and starts a **retransmission timer** for the oldest. If the acknowledgment does not arrive before the timer fires, the sender retransmits. Two mechanisms decide when: a timeout, and duplicate acknowledgments.

### The retransmission timeout

The timeout, the **RTO**, must be longer than the round-trip time or TCP retransmits data that was only slow. It must not be much longer or a lost segment stalls the connection. Round-trip times vary, so the RTO adapts. RFC 6298 (required by RFC 9293, section 3.8.1) defines the estimator with two variables: SRTT, a smoothed round-trip time, and RTTVAR, its mean deviation.

```text
first measurement R:
    SRTT   = R
    RTTVAR = R / 2
    RTO    = SRTT + max(G, 4 * RTTVAR)           (G = clock granularity)

each later measurement R':
    RTTVAR = (1 - 1/4) * RTTVAR + 1/4 * |SRTT - R'|    (uses the old SRTT)
    SRTT   = (1 - 1/8) * SRTT  + 1/8 * R'
    RTO    = SRTT + max(G, 4 * RTTVAR)
```

The rules around it (RFC 6298, section 2 and 5):

- Before any measurement the RTO is 1 second (rule 2.1).
- RFC 6298 rounds the RTO up to at least 1 second (rule 2.4). Linux does not: its floor is 200 ms (`net.ipv4.tcp_rto_min_us` = 200000 on this machine), which is visible as `rto:201` in the `ss -ti` output below.
- **Karn's algorithm** (RFC 6298, section 3): never take an RTT sample from a retransmitted segment, because the acknowledgment could belong to either transmission. Linux uses timestamps to take samples safely anyway.
- When the timer fires, retransmit the oldest unacknowledged segment, then **double the RTO** (rule 5.5, exponential backoff) up to at least 60 seconds.

The example implements the estimator and the backoff. Feeding it RTTs of 100, 120, 90, 300 and 100 ms shows how one slow sample pushes the RTO up (from 241 ms to 430 ms) and how it decays afterward:

<!-- example:networking/02-tcp/rto-estimator.mjs -->
**Node.js** (`rto-estimator.mjs`)

```js
// The retransmission timeout estimator of RFC 6298, section 2, and the back-off of section 5.5.
import assert from 'node:assert/strict';

const ALPHA = 1 / 8, BETA = 1 / 4, K = 4, G = 1; // G: clock granularity in ms
const MAX_RTO = 60_000; // RFC 6298 allows a maximum of at least 60 seconds

class RtoEstimator {
  srtt = null;
  rttvar = null;

  sample(r) {
    if (this.srtt === null) { // first measurement (section 2.2)
      this.srtt = r;
      this.rttvar = r / 2;
    } else { // later measurements (section 2.3): RTTVAR first, using the old SRTT
      this.rttvar = (1 - BETA) * this.rttvar + BETA * Math.abs(this.srtt - r);
      this.srtt = (1 - ALPHA) * this.srtt + ALPHA * r;
    }
    return this.rto();
  }

  rto() { return this.srtt + Math.max(G, K * this.rttvar); }
}

const est = new RtoEstimator();
const expected = [300.0, 272.5, 240.938, 429.883, 376.460];
[100, 120, 90, 300, 100].forEach((r, i) => {
  const rto = est.sample(r);
  console.log(`rtt ${String(r).padStart(3)} ms -> srtt ${est.srtt.toFixed(3).padStart(7)}  rttvar ${est.rttvar.toFixed(3).padStart(6)}  rto ${rto.toFixed(3).padStart(7)}`);
  assert.ok(Math.abs(rto - expected[i]) < 0.001, `rtt ${r}: ${rto} != ${expected[i]}`);
});

let rto = est.rto();
const waits = [];
for (let i = 0; i < 3; i++) { // each timeout doubles the RTO (section 5.5)
  rto = Math.min(rto * 2, MAX_RTO);
  waits.push(rto);
}
console.log('after 3 timeouts:', waits.map((w) => `${w.toFixed(1)} ms`).join(', '));
assert.ok(Math.abs(waits[2] - 376.460 * 8) < 0.01);
console.log('ok');
```
<!-- /example:networking/02-tcp/rto-estimator.mjs -->
<!-- example:networking/02-tcp/rto-estimator.py -->
**Python** (`rto-estimator.py`)

```python
# The retransmission timeout estimator of RFC 6298, section 2, and the back-off of section 5.5.
ALPHA, BETA, K, G = 1 / 8, 1 / 4, 4, 1  # G: clock granularity in ms
MAX_RTO = 60_000  # RFC 6298 allows a maximum of at least 60 seconds


class RtoEstimator:
    def __init__(self):
        self.srtt = None
        self.rttvar = None

    def sample(self, r):
        if self.srtt is None:  # first measurement (section 2.2)
            self.srtt, self.rttvar = r, r / 2
        else:  # later measurements (section 2.3): RTTVAR first, using the old SRTT
            self.rttvar = (1 - BETA) * self.rttvar + BETA * abs(self.srtt - r)
            self.srtt = (1 - ALPHA) * self.srtt + ALPHA * r
        return self.rto()

    def rto(self):
        return self.srtt + max(G, K * self.rttvar)


est = RtoEstimator()
expected = [300.0, 272.5, 240.938, 429.883, 376.460]
for r, want in zip([100, 120, 90, 300, 100], expected):
    rto = est.sample(r)
    print(f"rtt {r:>3} ms -> srtt {est.srtt:7.3f}  rttvar {est.rttvar:6.3f}  rto {rto:7.3f}")
    assert abs(rto - want) < 0.001, (r, rto, want)

rto = est.rto()
waits = []
for _ in range(3):  # each timeout doubles the RTO (section 5.5)
    rto = min(rto * 2, MAX_RTO)
    waits.append(rto)
print("after 3 timeouts:", ", ".join(f"{w:.1f} ms" for w in waits))
assert abs(waits[2] - 376.460 * 8) < 0.01
print("ok")
```
<!-- /example:networking/02-tcp/rto-estimator.py -->
<!-- example:networking/02-tcp/rto-estimator.go -->
**Go** (`rto-estimator.go`)

```go
// The retransmission timeout estimator of RFC 6298, section 2, and the back-off of section 5.5.
package main

import (
	"fmt"
	"log"
	"math"
)

const (
	alpha  = 1.0 / 8
	beta   = 1.0 / 4
	k      = 4
	g      = 1.0   // clock granularity in ms
	maxRTO = 60000 // RFC 6298 allows a maximum of at least 60 seconds
)

type estimator struct {
	srtt, rttvar float64
	started      bool
}

func (e *estimator) sample(r float64) float64 {
	if !e.started { // first measurement (section 2.2)
		e.srtt, e.rttvar, e.started = r, r/2, true
	} else { // later measurements (section 2.3): RTTVAR first, using the old SRTT
		e.rttvar = (1-beta)*e.rttvar + beta*math.Abs(e.srtt-r)
		e.srtt = (1-alpha)*e.srtt + alpha*r
	}
	return e.rto()
}

func (e *estimator) rto() float64 { return e.srtt + math.Max(g, k*e.rttvar) }

func main() {
	var e estimator
	expected := []float64{300.0, 272.5, 240.938, 429.883, 376.460}
	for i, r := range []float64{100, 120, 90, 300, 100} {
		rto := e.sample(r)
		fmt.Printf("rtt %3.0f ms -> srtt %7.3f  rttvar %6.3f  rto %7.3f\n", r, e.srtt, e.rttvar, rto)
		if math.Abs(rto-expected[i]) > 0.001 {
			log.Fatalf("rtt %v: %v != %v", r, rto, expected[i])
		}
	}
	rto := e.rto()
	var waits []float64
	for i := 0; i < 3; i++ { // each timeout doubles the RTO (section 5.5)
		rto = math.Min(rto*2, maxRTO)
		waits = append(waits, rto)
	}
	fmt.Printf("after 3 timeouts: %.1f ms, %.1f ms, %.1f ms\n", waits[0], waits[1], waits[2])
	if math.Abs(waits[2]-376.460*8) > 0.01 {
		log.Fatal("back-off is wrong")
	}
	fmt.Println("ok")
}
```
<!-- /example:networking/02-tcp/rto-estimator.go -->

```text
rtt 100 ms -> srtt 100.000  rttvar 50.000  rto 300.000
rtt 120 ms -> srtt 102.500  rttvar 42.500  rto 272.500
rtt  90 ms -> srtt 100.938  rttvar 35.000  rto 240.938
rtt 300 ms -> srtt 125.820  rttvar 76.016  rto 429.883
rtt 100 ms -> srtt 122.593  rttvar 63.467  rto 376.460
after 3 timeouts: 752.9 ms, 1505.8 ms, 3011.7 ms
ok
```

(The example uses G = 1 ms and does not apply a minimum, so the numbers show the formula itself. A Linux kernel would clamp these to 200 ms or more.)

The cost of a timeout is large. While the sender waits for the timer it sends nothing new, the connection is idle, and after the retransmission the congestion window drops to one segment (see below). A single lost segment that is only recovered by timeout can add 200 ms to several seconds to a request.

### Fast retransmit and selective acknowledgment

Waiting for a timer is slow if later segments keep arriving. A receiver that gets a segment beyond a gap sends an immediate duplicate ACK for the same number. The sender takes **three duplicate ACKs** as evidence of a loss and retransmits at once, without waiting for the RTO (fast retransmit, RFC 5681, section 3.2).

*Figure: segment 2 is lost, segments 3 to 5 produce duplicate ACKs for 2, and the third duplicate triggers the retransmission before the RTO.*

```mermaid
sequenceDiagram
    participant S as sender
    participant R as receiver
    S->>R: seg 1
    R->>S: ACK 2
    S--xR: seg 2 (lost)
    S->>R: seg 3
    R->>S: ACK 2 (dup 1)
    S->>R: seg 4
    R->>S: ACK 2 (dup 2)
    S->>R: seg 5
    R->>S: ACK 2 (dup 3)
    S->>R: seg 2 (fast retransmit)
    R->>S: ACK 6
```

Cumulative acknowledgments say what arrived in order and nothing about what came after the gap. **Selective acknowledgment** (SACK, RFC 2018) lets the receiver list the ranges it holds beyond the gap, so the sender retransmits only the missing bytes. `ss -ti` shows `sack` for a connection that negotiated it. Linux also uses RACK and tail loss probes (RFC 8985): it infers loss from the time since a later segment was acknowledged, and sends a probe for the last segments of a burst, where there are no later segments to generate duplicate ACKs.

### When the peer disappears

If retransmissions never succeed, TCP gives up after a threshold (R2 in RFC 9293, section 3.8.3, which "SHOULD correspond to at least 100 seconds"). Linux sets it with `net.ipv4.tcp_retries2`, default 15. With the exponential backoff starting from 200 ms and capped, the kernel documentation gives 924.6 seconds, about 15 minutes, as the lower bound of the effective timeout. So a program writing to a host that silently vanished sees `ETIMEDOUT` after roughly a quarter of an hour. A service that cannot wait that long needs its own deadline on the request, and can set `TCP_USER_TIMEOUT` (RFC 5482) on the socket to bound how long transmitted data may stay unacknowledged. Node.js has no API for it, Python exposes `socket.TCP_USER_TIMEOUT` on Linux, and Go needs a `syscall` call.

## Flow control: the receive window

The receiver has a finite buffer. In every segment it sends, the **window** field says how many more bytes it can accept beyond the acknowledgment number. The sender never has more than that unacknowledged (RFC 9293, section 3.8.6). The receive window protects the receiver. The congestion window (next section) protects the network. The sender obeys the smaller of the two.

### The window in `ss`

Here is a real connection after twenty 1,000-byte exchanges, as `ss -tnoi` prints it, with the keepalive option set. Lines are shortened with `...` and only the fields used in this chapter are kept:

```text
$ ss -tnoi '( sport = :47009 or dport = :47009 )'
State Recv-Q Send-Q Local Address:Port  Peer Address:Port
ESTAB 0      0          127.0.0.1:56614    127.0.0.1:47009 timer:(keepalive,29sec,0)
     ts sack cubic wscale:10,10 rto:201 rtt:0.009/0.007 mss:33280 pmtu:65535 rcvmss:536 advmss:65483 cwnd:10 ...
     ... lastsnd:3 lastrcv:3 lastack:3 ... delivered:21 app_limited rcv_space:65495 ... snd_wnd:66560 rcv_wnd:65536
```

| Field | Meaning |
|---|---|
| `ts sack` | Timestamps and selective acknowledgments were negotiated. |
| `cubic` | The congestion control algorithm of this connection. |
| `wscale:10,10` | Window scale shift of the peer and of this side. Both 10, so the window unit is 1024 bytes. |
| `rto:201` | Current retransmission timeout in ms. It sits at the floor of about 200 ms. |
| `rtt:0.009/0.007` | Smoothed RTT and its deviation in ms. Nine microseconds on loopback. |
| `mss:33280`, `advmss:65483` | The segment size in use, and the largest this side advertised. |
| `cwnd:10` | Congestion window in segments. 10 is the initial window. |
| `snd_wnd:66560` | The window the peer advertised, in bytes. |
| `rcv_wnd:65536` | The window this side advertises. |
| `app_limited` | The sender has run out of data, not out of window. |
| `timer:(keepalive,29sec,0)` | Next timer: keepalive probe in 29 seconds. |

### A slow reader fills the window

The kernel's receive buffer starts at `net.ipv4.tcp_rmem` = `4096 131072 33554432` (minimum, default, maximum in bytes) on this machine, and the kernel tunes the size per connection up to the maximum. The advertised window shrinks as the buffer fills. Here a sender wrote 100,000 bytes to a peer that did not call `recv`. `ss -tmn` shows the unread bytes in `Recv-Q` on the receiving socket, with the memory accounting from `-m`:

```text
$ ss -tmn '( sport = :47009 or dport = :47009 )'
State Recv-Q Send-Q Local Address:Port  Peer Address:Port
ESTAB 0      0          127.0.0.1:56614    127.0.0.1:47009
	 skmem:(r0,rb131072,t0,tb2626560,f0,w0,o0,bl0,d0)
ESTAB 100000 0          127.0.0.1:47009    127.0.0.1:56614
	 skmem:(r102880,rb131072,t0,tb2626560,f3616,w0,o0,bl0,d1)
```

The second socket holds 100,000 unread bytes (`Recv-Q`), and the kernel accounts 102,880 bytes (`r`) of a 131,072-byte buffer (`rb`). If the reader stays idle, the window reaches zero. The sender then stops, keeps its data in `Send-Q`, and sends a **zero-window probe** after the RTO, with exponentially growing intervals (RFC 9293, section 3.8.6.1), to learn when the window reopens. In the application this shows as a `write` that blocks (Python, Go) or a Node.js `socket.write()` that returns `false` and buffers in user space until `drain`. That chain is **backpressure**, and it works only if the application stops producing when `write` says so (chapter 3).

How to see it when it goes wrong: on the sender, `Send-Q` is large and stays large. On the receiver, `Recv-Q` is large, which means the application is slow to read. `ss -ti` shows `snd_wnd:0` or a small `rcv_space` during a stall.

### The window limits throughput

The sender can have at most one window of data in flight per round trip, so the throughput ceiling of a connection is window / RTT. With the unscaled 65,535-byte window and an RTT of 100 ms, the ceiling is 65,535 * 8 / 0.1 = 5.2 Mbit/s, no matter how fast the link is. To fill a 1 Gbit/s path of 100 ms, the window must reach the **bandwidth-delay product**: 1 Gbit/s * 0.1 s = 12.5 MB. That needs window scaling and a receive buffer of that size. Linux's automatic buffer tuning handles it, up to the third `tcp_rmem` value. A program that calls `setsockopt(SO_RCVBUF)` disables that tuning for its socket, a common way to slow a transfer by accident.

The receiver also avoids sending tiny window updates, and the sender avoids sending tiny segments, to prevent "silly window syndrome" (RFC 9293, section 3.8.6.2).

## Congestion control

Flow control protects the receiver. **Congestion control** protects the network between the two. Without it, every sender would push data at the receiver's window size, routers would drop the excess, retransmissions would add load, and throughput would collapse (the congestion collapse of 1986 that led to Van Jacobson's algorithms). RFC 9293, section 3.8.2 requires every TCP implementation to have slow start, congestion avoidance and exponential backoff of the RTO.

The sender keeps a **congestion window** (`cwnd`, in bytes or segments) and sends at most `min(cwnd, receive window)` unacknowledged bytes. It cannot see the network, so it infers congestion from loss and adjusts `cwnd`.

### Slow start and congestion avoidance

- **Initial window.** A new connection starts with `cwnd` = 10 segments (RFC 6928: `min(10 * MSS, max(2 * MSS, 14600))`), which is the `cwnd:10` in the `ss` output above. RFC 5681 allowed only 2 to 4.
- **Slow start.** While `cwnd < ssthresh`, each ACK increases `cwnd` by one segment. Because an RTT's worth of ACKs arrives per RTT, `cwnd` doubles every RTT. It is "slow" only compared to sending everything at once. `ssthresh` (slow start threshold) begins at a very large value.
- **Congestion avoidance.** Once `cwnd >= ssthresh`, growth turns linear: about one segment per RTT (RFC 5681, section 3.1).
- **Loss by timeout.** The network is badly congested or the path broke. Set `ssthresh = max(FlightSize / 2, 2 * SMSS)` (RFC 5681, equation 4), set `cwnd` to one segment and start slow start again.
- **Loss by three duplicate ACKs.** Segments are still arriving, so the network is not broken. Fast retransmit resends the lost segment, and **fast recovery** halves `ssthresh`, sets `cwnd = ssthresh` (plus three segments for the duplicates) and keeps sending new data. When a new ACK arrives, congestion avoidance continues from `cwnd = ssthresh`.

The effect of slow start on a download, for a 1,460-byte MSS, an initial window of 10 segments and a 50 ms RTT, assuming no loss and a receive window that does not limit:

| Round trip | `cwnd` (segments) | Sent in this round trip | Total sent |
|---|---|---|---|
| 1 | 10 | 14.6 KB | 14.6 KB |
| 2 | 20 | 29.2 KB | 43.8 KB |
| 3 | 40 | 58.4 KB | 102 KB |
| 4 | 80 | 116.8 KB | 219 KB |
| 5 | 160 | 233.6 KB | 452 KB |
| 6 | 320 | 467.2 KB | 920 KB |
| 7 | 640 | 934.4 KB | 1,854 KB |

A 1 MB response (718 segments) therefore needs 7 round trips after the handshake, 350 ms at 50 ms, even on an idle 10 Gbit/s network. This is why a new connection is slow for small and medium transfers whatever the bandwidth, and why connection reuse helps twice: no handshake and a grown `cwnd`.

### Idle connections restart slow start

After an idle period longer than one RTO, Linux resets `cwnd` to the initial window (`net.ipv4.tcp_slow_start_after_idle`, default 1; RFC 5681, section 4.1 motivates it, RFC 2861 describes this behavior). A pooled connection that carries a burst of traffic every few seconds therefore goes through slow start again on every burst. For long-lived backend connections with bursty traffic, setting it to 0 keeps the window. Consider that the path's capacity may have changed and the peer may have less room than before, so do this only between services on a controlled network.

### Reno, CUBIC and BBR

Reno (RFC 5681 with NewReno recovery, RFC 6582) halves `cwnd` on loss and grows it by one segment per RTT afterward. On a path with a large bandwidth-delay product, recovering from a halving can take thousands of round trips, so Reno underuses fast, long links.

**CUBIC** (RFC 9438, the default on most Linux distributions) changes the shape of the recovery. After a loss at window `W_max`, it reduces to `0.7 * W_max` (`beta_cubic`, section 4.6), then grows `cwnd` along a cubic function of the time since the loss (section 4.2):

```text
W(t) = C * (t - K)^3 + W_max        C = 0.4 segments/s^3,  K = cbrt(W_max * (1 - 0.7) / C)
```

The curve rises steeply at first, flattens as it approaches the old `W_max` at time `K`, then turns convex and probes upward for more capacity. Growth depends on elapsed time, not on RTT, so flows with different RTTs compete more fairly. With `W_max` = 100 segments:

| Time since loss t (s) | 0 | 1 | 2 | 3 | 4 | 4.22 (= K) | 6 | 8 |
|---|---|---|---|---|---|---|---|---|
| `W(t)` (segments) | 70.0 | 86.7 | 95.6 | 99.3 | 100.0 | 100.0 | 102.3 | 121.7 |

**BBR** ("Bottleneck Bandwidth and Round-trip propagation time") does not treat loss as the main signal. It estimates the bottleneck bandwidth and the minimum RTT from the acknowledgments, paces packets at the estimated rate, and limits the data in flight to a small multiple of the bandwidth-delay product. On paths with random loss or shallow buffers it sustains higher throughput than CUBIC, and with deep buffers it keeps queues, and so latency, shorter. It is not an RFC yet. Its specification is an Internet-Draft of the IETF congestion control working group, and the version shipped in mainline Linux since 4.9 is the first version, BBRv1. BBR flows can take an unfair share next to CUBIC flows, so evaluate on your own paths before a fleet-wide switch.

Select the algorithm per system with `sysctl net.ipv4.tcp_congestion_control`, or per socket with `setsockopt(TCP_CONGESTION)`. On this machine:

```text
$ sysctl net.ipv4.tcp_available_congestion_control
net.ipv4.tcp_available_congestion_control = reno cubic
$ cat /proc/sys/net/ipv4/tcp_congestion_control
cubic
```

`bbr` appears in the list after `modprobe tcp_bbr`. The algorithm matters only on the sender side: a server's choice shapes the speed of its responses. The practical guidance for a typical backend inside one data center is to keep the default. Changing it pays off on long, lossy paths such as user-facing traffic and cross-region replication.

## Nagle and delayed acknowledgment

### The two rules

**Nagle's algorithm** (RFC 896, RFC 9293, section 3.7.4) reduces the number of tiny segments. If there is unacknowledged data in flight, the sender holds back new small data until either the outstanding data is acknowledged or enough data has accumulated to fill a full segment. An application that writes one byte at a time would otherwise send a 41-byte packet per byte.

**Delayed acknowledgment** (RFC 9293, section 3.8.6.3) reduces the number of pure ACKs. A receiver may wait before acknowledging, hoping to piggyback the ACK on response data or to acknowledge two segments at once. The delay must be under 0.5 seconds, and the receiver should acknowledge at least every second full-sized segment. Linux waits up to 40 ms: `ss -ti` shows `ato:40` for such a connection.

### The stall

Each rule is sound. Together they deadlock for one timer period in the **write-write-read** pattern:

*Figure: the sender's second small write waits for the ACK of the first, and the receiver delays that ACK because it has not yet seen a full request, so both wait for the 40 ms timer.*

```mermaid
sequenceDiagram
    participant C as client (Nagle on)
    participant S as server (delayed ACK)
    C->>S: write 1 (5 bytes) sent immediately
    Note over C: write 2 (5 bytes) held back by Nagle, waiting for an ACK
    Note over S: has 5 of 10 bytes, delays the ACK up to 40 ms
    Note over S: 40 ms timer fires
    S->>C: ACK
    C->>S: write 2 (5 bytes)
    Note over S: request complete
    S->>C: reply, piggybacks the ACK
```

The pattern appears whenever a client sends a header and a body with separate writes, or a request line and then headers, and then waits for the reply. HTTP clients and RPC libraries that write a frame header and the payload separately have shipped this bug repeatedly.

### Measuring it

The example runs the exchange five times with Nagle enabled (`TCP_NODELAY` off) and five times with `TCP_NODELAY` on, and prints the round-trip times. It asserts what is deterministic: each reply is `ok`, and (in Python and Go, which can read the option back) the option has the value that was set. It does not assert the timings, because whether the stall appears depends on the operating system, the kernel version and the load. Node.js has `setNoDelay` but no call to read the option back.

<!-- example:networking/02-tcp/nagle-delayed-ack.mjs -->
**Node.js** (`nagle-delayed-ack.mjs`)

```js
// Write-write-read with small writes, Nagle's algorithm on and off (TCP_NODELAY).
// The client sends a 5-byte header and a 5-byte body with two writes, then waits for a reply.
// With Nagle on, the second write waits for the ACK of the first, and the server delays that ACK.
// Whether the stall shows depends on the kernel, so the example asserts the data and prints the timings.
// Node.js can set TCP_NODELAY (setNoDelay) but has no call to read it back.
import assert from 'node:assert/strict';
import net from 'node:net';
import { once } from 'node:events';

const ROUNDS = 5;

async function measure(nodelay) {
  const server = net.createServer((conn) => {
    let got = 0;
    conn.on('data', (d) => {
      got += d.length;
      if (got >= 10) { got -= 10; conn.write('ok'); }
    });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const client = net.connect({ port: server.address().port, host: '127.0.0.1' });
  await once(client, 'connect');
  client.setNoDelay(nodelay);
  const times = [];
  for (let i = 0; i < ROUNDS; i++) {
    const start = process.hrtime.bigint();
    const reply = once(client, 'data');
    client.write('hdr-1');
    client.write('body1');
    const [data] = await reply;
    assert.equal(data.toString(), 'ok');
    times.push(Number(process.hrtime.bigint() - start) / 1e6);
  }
  client.destroy();
  server.close();
  return times;
}

for (const nodelay of [false, true]) {
  const times = await measure(nodelay);
  console.log(`TCP_NODELAY ${nodelay ? 'on ' : 'off'}: ${times.map((t) => t.toFixed(2).padStart(6)).join(' ')} ms per round trip`);
}
console.log('ok');
```
<!-- /example:networking/02-tcp/nagle-delayed-ack.mjs -->
<!-- example:networking/02-tcp/nagle-delayed-ack.py -->
**Python** (`nagle-delayed-ack.py`)

```python
# Write-write-read with small writes, Nagle's algorithm on and off (TCP_NODELAY).
# The client sends a 5-byte header and a 5-byte body with two send calls, then waits for a reply.
# With Nagle on, the second send waits for the ACK of the first, and the server delays that ACK.
# Whether the stall shows depends on the kernel, so the example asserts the option and the data and prints the timings.
import socket
import threading
import time

ROUNDS = 5


def server_loop(listener):
    conn, _ = listener.accept()
    with conn:
        while True:
            got = b""
            while len(got) < 10:
                chunk = conn.recv(100)
                if not chunk:
                    return
                got += chunk
            conn.sendall(b"ok")


def measure(nodelay):
    listener = socket.socket()
    listener.bind(("127.0.0.1", 0))
    listener.listen()
    thread = threading.Thread(target=server_loop, args=(listener,))
    thread.start()
    client = socket.create_connection(listener.getsockname())
    client.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, int(nodelay))
    assert bool(client.getsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY)) == nodelay
    times = []
    for _ in range(ROUNDS):
        start = time.perf_counter()
        client.sendall(b"hdr-1")
        client.sendall(b"body1")
        assert client.recv(10) == b"ok"
        times.append((time.perf_counter() - start) * 1000)
    client.close()
    thread.join()
    listener.close()
    return times


plain = socket.socket()
assert plain.getsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY) == 0  # Python leaves Nagle on by default
plain.close()

for nodelay in (False, True):
    times = measure(nodelay)
    label = "TCP_NODELAY on " if nodelay else "TCP_NODELAY off"
    print(f"{label}: " + " ".join(f"{t:6.2f}" for t in times) + " ms per round trip")
print("ok")
```
<!-- /example:networking/02-tcp/nagle-delayed-ack.py -->
<!-- example:networking/02-tcp/nagle-delayed-ack.go -->
**Go** (`nagle-delayed-ack.go`)

```go
// Write-write-read with small writes, Nagle's algorithm on and off (TCP_NODELAY).
// The client sends a 5-byte header and a 5-byte body with two writes, then waits for a reply.
// With Nagle on, the second write waits for the ACK of the first, and the server delays that ACK.
// Whether the stall shows depends on the kernel, so the example asserts the option and the data and prints the timings.
// Go sets TCP_NODELAY on every new TCP connection, so the "off" case turns it off explicitly.
package main

import (
	"fmt"
	"io"
	"log"
	"net"
	"syscall"
	"time"
)

const rounds = 5

// noDelay reads TCP_NODELAY back from the kernel (Unix only).
func noDelay(c *net.TCPConn) bool {
	raw, err := c.SyscallConn()
	if err != nil {
		log.Fatal(err)
	}
	var v int
	raw.Control(func(fd uintptr) {
		v, err = syscall.GetsockoptInt(int(fd), syscall.IPPROTO_TCP, syscall.TCP_NODELAY)
	})
	if err != nil {
		log.Fatal(err)
	}
	return v != 0
}

func measure(nodelay bool) []float64 {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		log.Fatal(err)
	}
	defer ln.Close()
	go func() {
		conn, err := ln.Accept()
		if err != nil {
			return
		}
		defer conn.Close()
		buf := make([]byte, 10)
		for {
			if _, err := io.ReadFull(conn, buf); err != nil {
				return
			}
			conn.Write([]byte("ok"))
		}
	}()
	c, err := net.Dial("tcp", ln.Addr().String())
	if err != nil {
		log.Fatal(err)
	}
	defer c.Close()
	client := c.(*net.TCPConn)
	if !noDelay(client) {
		log.Fatal("Go should enable TCP_NODELAY by default")
	}
	client.SetNoDelay(nodelay)
	if noDelay(client) != nodelay {
		log.Fatal("TCP_NODELAY was not applied")
	}
	var times []float64
	reply := make([]byte, 2)
	for i := 0; i < rounds; i++ {
		start := time.Now()
		client.Write([]byte("hdr-1"))
		client.Write([]byte("body1"))
		if _, err := io.ReadFull(client, reply); err != nil || string(reply) != "ok" {
			log.Fatal("bad reply: ", err)
		}
		times = append(times, float64(time.Since(start).Microseconds())/1000)
	}
	return times
}

func main() {
	for _, nodelay := range []bool{false, true} {
		label := "off"
		if nodelay {
			label = "on "
		}
		fmt.Printf("TCP_NODELAY %s:", label)
		for _, t := range measure(nodelay) {
			fmt.Printf(" %6.2f", t)
		}
		fmt.Println(" ms per round trip")
	}
	fmt.Println("ok")
}
```
<!-- /example:networking/02-tcp/nagle-delayed-ack.go -->

Output from one run of each on this machine:

```text
# Python
TCP_NODELAY off:   0.18  40.96  42.19  42.01  41.90 ms per round trip
TCP_NODELAY on :   0.13   0.05   0.04   0.05   0.05 ms per round trip
# Node.js
TCP_NODELAY off:   2.47  42.55  44.80  42.55  41.47 ms per round trip
TCP_NODELAY on :   2.06   0.35   0.15   0.13   0.12 ms per round trip
```

The first exchange is fast because Linux starts a new connection in "quick ACK" mode and acknowledges the first segments immediately. Delayed acknowledgments start after that. The stall repeats on the later exchanges at about 41 ms, which is the Linux delayed-ACK timer (40 ms) plus scheduling. (Node.js shows a slower first round because it is loading code paths for the first time.) On macOS or Windows the timer is different (about 100 to 200 ms), and a kernel with different heuristics may show no stall at all.

### The fixes

1. **Write once.** Build the whole request in a buffer and send it with a single `write`, or with `writev` (Node.js `socket.cork()` and `uncork()`, Go `net.Buffers`). This is correct everywhere and needs no option.
2. **Set `TCP_NODELAY`.** The sender stops holding small writes. This is right for request/response protocols and interactive traffic. The cost is more small packets if the application writes tiny pieces.
3. **Linux `TCP_CORK` or `MSG_MORE`.** The application tells the kernel "more data is coming" and the kernel holds the partial segment until uncorked. Use it for a header followed by a file.

Defaults differ by language, and it matters:

| Runtime | Default for a new TCP socket |
|---|---|
| Go | `TCP_NODELAY` is **on** (`net` package documentation). The example asserts it. |
| Node.js `net` | Off. `net.createServer` and `net.connect` accept `noDelay`. |
| Node.js `http` (18.0 and later) | On for servers (`http.createServer`'s `noDelay` option defaults to true). |
| Python `socket` | Off. Enable with `sock.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)`. |

The Linux kernel also has `tcp_autocorking` (on by default), which merges consecutive small writes while an earlier packet is still queued in the local network stack. It reduces the packet count, but it does not remove the Nagle/delayed-ACK stall, which depends on acknowledgments from the peer.

## TIME_WAIT

The side that closes a connection first ends in `TIME_WAIT` and stays there for **2 MSL** (RFC 9293, section 3.6.1). The socket no longer carries data. The kernel keeps a small record of the connection for two reasons:

1. **Reliable close.** The last segment of the close sequence is the active closer's ACK of the peer's FIN. If that ACK is lost, the peer retransmits its FIN. A side that had already vanished would answer the retransmission with a RST, and the peer would report an error after a normal close. In `TIME_WAIT` the side can re-acknowledge.
2. **No confusion between incarnations.** A delayed segment from the old connection could arrive after a new connection with the same four-tuple (source IP and port, destination IP and port) has started, and be accepted as valid data. While the old entry exists, the host rejects such a new connection or segments from the old one (RFC 9293, section 3.4.1 and 3.6.1).

The MSL is the maximum segment lifetime. RFC 9293 takes it as 2 minutes, which would make `TIME_WAIT` 4 minutes. Linux fixes it at 60 seconds, a compile-time constant that no sysctl changes (`net.ipv4.tcp_fin_timeout` looks related but only controls orphaned `FIN-WAIT-2` sockets). The `timer:(timewait,59sec,0)` in the `ss -o` output above is that 60 seconds counting down.

### Who holds TIME_WAIT

It is not "the client" or "the server". It is whoever closes first. An HTTP server that closes each connection after the response, or that closes idle keep-alive connections, accumulates `TIME_WAIT` sockets itself. The following was produced by a listener that accepted 1,000 connections and closed each immediately. The listener holds all the `TIME_WAIT` sockets:

```text
$ ss -tan state time-wait 'sport = :50143' | tail -n +2 | wc -l
1000
$ ss -tan state time-wait 'sport = :50143' | head -4
Recv-Q Send-Q Local Address:Port  Peer Address:Port
0      0          127.0.0.1:50143    127.0.0.1:36100
0      0          127.0.0.1:50143    127.0.0.1:33220
0      0          127.0.0.1:50143    127.0.0.1:34760
```

### Is it a problem

A `TIME_WAIT` socket costs a few hundred bytes. Tens of thousands are harmless in memory. `TIME_WAIT` becomes a problem in one situation: a **client** that opens many short connections to the **same destination address and port**.

A connection is identified by its four-tuple. To one destination IP and port, the only free variable is the local port, drawn from `net.ipv4.ip_local_port_range` (32768 to 60999 here: 28,232 ports). Each closed connection blocks its port pair for 60 seconds, so the sustainable rate is

```text
28,232 ports / 60 s = 470 new connections per second per (source IP, destination IP, destination port)
```

Above that rate `connect` fails with `EADDRNOTAVAIL` ("Cannot assign requested address"). In Node.js the message reads `connect EADDRNOTAVAIL 10.0.0.5:5432 - Local (0.0.0.0:0)`. The limit is per destination tuple, so connections to different servers do not compete, which is why the problem typically appears between a service and one database, cache or proxy.

### What to do

In order of preference:

1. **Reuse connections.** A pool or HTTP keep-alive removes the short connections. This also removes handshake cost and slow start. It is the right fix.
2. **Make the peer with many clients close first.** If a server accumulates `TIME_WAIT` and a client is willing to close, the state moves to the client, which has one destination.
3. **Widen the port range or add source addresses.** `net.ipv4.ip_local_port_range = 10240 65535` nearly doubles the ports. A second source IP, or a second destination port or address (two proxy instances), doubles the tuple space.
4. **Allow safe reuse on the client.** `net.ipv4.tcp_tw_reuse` lets `connect` take a port whose old connection is in `TIME_WAIT`, if timestamps prove that the new connection's segments cannot be confused with the old ones (the mechanism of RFC 6191). It applies to outgoing connections only. Values: 0 off, 1 on for all traffic, 2 on for loopback only. The default here is 2. The kernel documentation says to change it only on expert advice, and the setting helps only when both ends use timestamps.
5. **Never use `tcp_tw_recycle`.** It broke clients behind NAT and was removed in Linux 4.12. Advice that still mentions it is obsolete.
6. **`SO_LINGER` with 0 avoids `TIME_WAIT`** by aborting with RST. It also loses data. Do not use it to hide a connection-churn problem.

`net.ipv4.tcp_max_tw_buckets` (32768 here) caps the number of `TIME_WAIT` sockets. Above the cap the kernel destroys the oldest ones early and logs `TCP: time wait bucket table overflow`. That removes the protection `TIME_WAIT` provides, so treat a hit as a symptom to fix, not a tuning target.

## Keepalive and dead connections

TCP sends nothing on an idle connection, and a connection can therefore outlive its peer without either side knowing. A machine that lost power, a cable cut, or a firewall or NAT gateway that dropped its table entry after an idle timeout leaves the other endpoint in `ESTAB` until it sends data. The next write then waits through the whole retransmission sequence (about 15 minutes on Linux) or gets a reset from a device that no longer knows the connection.

**TCP keepalive** (RFC 9293, section 3.8.4) sends a probe on an idle connection: a segment with sequence number `SND.NXT - 1`, which is a duplicate of a byte already acknowledged. A live peer answers with an ACK. A peer that lost the connection answers with a RST. No answer after several probes means the connection is dead. The RFC's rules are that keepalive MUST be off by default and configurable per connection, and the idle time before the first probe MUST default to at least two hours.

Linux follows that:

| Setting | Socket option | System default | Meaning |
|---|---|---|---|
| Enable | `SO_KEEPALIVE` | off | Without it no probes are sent. |
| Idle time | `TCP_KEEPIDLE` | `net.ipv4.tcp_keepalive_time` = 7200 s | Idle time before the first probe. |
| Interval | `TCP_KEEPINTVL` | `net.ipv4.tcp_keepalive_intvl` = 75 s | Time between probes. |
| Count | `TCP_KEEPCNT` | `net.ipv4.tcp_keepalive_probes` = 9 | Unanswered probes before the connection is dropped. |

With defaults a dead peer is detected after 7200 + 9 * 75 = 7875 seconds, over two hours, which is useless against a firewall that forgets idle connections after a few minutes (idle timeouts of 60 to 350 seconds are common in cloud load balancers and NAT gateways; check yours). A useful configuration probes more often than the shortest idle timeout on the path, for example idle 30 s, interval 10 s, 3 probes, which detects a dead peer within 60 seconds. The `ss -o` timer shows the setting in effect. The connection in the output above had `TCP_KEEPIDLE` set to 30:

```text
ESTAB 0      0          127.0.0.1:56614    127.0.0.1:47009 timer:(keepalive,29sec,0)
```

Each runtime sets it differently, and the defaults differ from the kernel's. These values were read back with `getsockopt` on this machine:

| Runtime | API | Values observed |
|---|---|---|
| Node.js 22 | `socket.setKeepAlive(true, 5000)` | idle 5 s, interval 1 s, count 10. The function takes only the initial delay. libuv 1.51 chooses interval and count. |
| Go 1.27 | On by default for dialed and accepted connections. `net.Dialer.KeepAlive`, and `KeepAliveConfig` since Go 1.23. | idle 15 s, interval 15 s, count 9 |
| Python 3.15 | `setsockopt(SOL_SOCKET, SO_KEEPALIVE, 1)` then `TCP_KEEPIDLE`, `TCP_KEEPINTVL`, `TCP_KEEPCNT` | Off by default. The kernel defaults apply until set. |

Keepalive has two limits. It does not fire while the connection has unacknowledged data: then retransmission governs, and `TCP_USER_TIMEOUT` bounds it. And it tells you the kernel of the peer is alive, not that its application is making progress. A hung process still answers keepalive probes. Application-level heartbeats and timeouts (chapter 9) cover that.

## The accept backlog and SYN cookies

A listening socket does not hand out connections one by one as SYNs arrive. The kernel completes handshakes on its own and queues the results until the application calls `accept`. Linux keeps two queues for a listener:

*Figure: a SYN creates an entry in the SYN queue, the final ACK moves it to the accept queue, and accept removes it, and each queue has a limit and a failure behavior.*

```mermaid
flowchart LR
    SYN["SYN arrives"] --> SQ["SYN queue<br>SYN_RECV entries<br>limit: tcp_max_syn_backlog"]
    SQ -- "final ACK" --> AQ["accept queue<br>ESTABLISHED, not accepted<br>limit: min(backlog, somaxconn)"]
    AQ -- "accept()" --> APP["application"]
    SQ -- "full" --> COOKIE["SYN cookies<br>if tcp_syncookies"]
    AQ -- "full" --> DROP["drop SYN or ACK<br>client retries"]
```

- The **SYN queue** holds connections in `SYN-RECV`. Each entry costs about 304 bytes (kernel documentation). If the final ACK never arrives, the kernel retransmits the SYN-ACK up to `net.ipv4.tcp_synack_retries` = 5 times.
- The **accept queue** holds established connections the application has not accepted. Its size is the `backlog` argument of `listen`, capped by `net.core.somaxconn`.

### Reading the queues

For a socket in `LISTEN` state, `ss -ltn` reuses two columns: `Recv-Q` is the **current length of the accept queue** and `Send-Q` is its **maximum size**. Each runtime asks for a different default backlog, and the result can be read with `ss`. On this machine (`somaxconn` = 4096):

| Runtime | `listen()` backlog requested | `Send-Q` in `ss -ltn` |
|---|---|---|
| Node.js `server.listen()` | 511 | 511 |
| Python `sock.listen()` | 128 | 128 |
| Go `net.Listen` | reads `somaxconn` at startup | 4096 |

To make the queue overflow, listen with a backlog of 1 and never call `accept`. Five clients connect. This is the real output, run on this machine:

```text
$ ss -tan 'sport = :33523 or dport = :33523'
State    Recv-Q Send-Q Local Address:Port  Peer Address:Port
LISTEN   2      1          127.0.0.1:33523      0.0.0.0:*
ESTAB    0      0          127.0.0.1:33523    127.0.0.1:56136
ESTAB    0      0          127.0.0.1:33523    127.0.0.1:56124
ESTAB    0      0          127.0.0.1:56124    127.0.0.1:33523
ESTAB    0      0          127.0.0.1:56136    127.0.0.1:33523
SYN-SENT 0      1          127.0.0.1:56142    127.0.0.1:33523
SYN-SENT 0      1          127.0.0.1:56150    127.0.0.1:33523
SYN-SENT 0      1          127.0.0.1:56156    127.0.0.1:33523
$ nstat | grep -E 'ListenOverflows|ListenDrops'
TcpExtListenOverflows           3                  0.0
TcpExtListenDrops               3                  0.0
```

The listener shows `Recv-Q 2, Send-Q 1`: two connections wait although the backlog is 1, because Linux admits `backlog + 1`. The two admitted clients are `ESTAB` (their pair appears from both sides). The other three clients are stuck in `SYN-SENT`: the server dropped their SYNs because the accept queue was full, and each client retransmits after 1 s, 2 s, 4 s. The counters `ListenOverflows` and `ListenDrops` each rose by 3.

From the client's view a full queue looks like slow connects, `connect` timeouts or, when only the final ACK is dropped, a connection that the client considers established while the server still has it in `SYN-RECV`. If the client writes first, the data is retransmitted and the server drops it until room appears. With `net.ipv4.tcp_abort_on_overflow=1` the server sends a RST instead, which turns the stall into `ECONNRESET`. The kernel documentation recommends enabling it only if the daemon cannot be tuned to accept faster.

How to see it when it goes wrong:

```text
ss -ltn                                 # Recv-Q near Send-Q on a listener means the app is not accepting fast enough
nstat -az TcpExtListenOverflows TcpExtListenDrops   # counters that only go up under overflow
ss -tan state syn-recv | wc -l          # size of the SYN queue right now
```

The cure is an application that calls `accept` promptly (a blocked event loop or an exhausted worker pool is the usual cause), and a backlog that covers bursts (`listen(511)` or more, with `somaxconn` raised to match).

### SYN cookies

An attacker can send SYNs from forged addresses and never complete the handshake. Each SYN consumes a SYN-queue entry until it expires, and when the queue is full, real clients are refused. This is a **SYN flood** (RFC 4987).

**SYN cookies** remove the state. When the SYN queue overflows and `net.ipv4.tcp_syncookies` is 1 (the default here, and on most distributions), the server answers the SYN without storing anything. It encodes the needed information into the initial sequence number of the SYN-ACK: a coarse timestamp, an index for the MSS and a keyed hash of the four-tuple. A legitimate client's final ACK carries that number plus one, so the server recomputes the hash, validates it, and creates the connection at that moment. An attacker who never sends the ACK costs the server nothing.

Cookies have a price: the server cannot remember the options from the SYN (window scale, SACK) beyond what the cookie can encode. Linux stores some of them in the timestamp value when timestamps are in use. The kernel documentation describes the setting as a fallback for attacks, not a way to serve legitimate load, and it warns that cookies "seriously violate TCP protocol". When the kernel logs `Possible SYN flooding on port N. Sending cookies.`, check whether the cause is an attack or a listener that is overloaded by real connections: `ss -tan state syn-recv` and the source addresses tell which.

## Failure modes

| Symptom | Cause | Fix |
|---|---|---|
| Requests that write a header and a body take 40 ms (200 ms on some systems) extra, and the time is the same at any load | Nagle's algorithm meets delayed ACK in a write-write-read pattern | Send the request with one write, or set `TCP_NODELAY` |
| `ECONNRESET` after `close` on the server, and the client never reads the response | Server closed with unread request bytes, so the kernel sent RST and the client discarded the received response | Read and discard the body, or `shutdown(SHUT_WR)`, wait for the client's FIN, then close |
| `ECONNRESET` on a connection from a pool after a quiet period | A load balancer or NAT gateway dropped the idle connection and answered the next segment with RST | Enable keepalive shorter than the idle timeout, or close pooled connections before it, and retry idempotent requests on a fresh connection |
| `EPIPE` on write, or a process killed by `SIGPIPE` | Write after the peer closed. The first write triggered the RST and the second failed | Handle the error (Python and Go return it, ignore `SIGPIPE` in C), check for end of stream before reuse |
| Hundreds or thousands of sockets in `CLOSE-WAIT` that never go away | The application reads end of stream and does not call `close` | Close in the end-of-stream handler and in every error path. Find the leak with `ss -tanp state close-wait` |
| Many sockets in `FIN-WAIT-2` | The peer keeps its side open, or it is gone and the local side is not orphaned | Fix the peer to close. Orphaned sockets time out after `tcp_fin_timeout` (60 s) |
| `connect EADDRNOTAVAIL` at a few hundred connections per second to one server | Ephemeral ports used up by `TIME_WAIT`: 28,232 ports / 60 s | Pool connections, widen `ip_local_port_range`, add a destination or source address, consider `tcp_tw_reuse` |
| `connect` hangs for about two minutes, then `ETIMEDOUT` | SYNs are dropped by a firewall, a wrong route, or a full accept queue | Set a connect timeout. Check `ss -ltn` on the server and `nstat` for `ListenOverflows` |
| `connect` fails at once with `ECONNREFUSED` | Nothing listens on that address and port | Check the service, bind address (`127.0.0.1` vs `0.0.0.0`) and port |
| A write to a machine that died blocks for 15 minutes | No keepalive, and retransmissions follow `tcp_retries2` | Application deadlines, `TCP_USER_TIMEOUT`, shorter keepalive |
| Transfers run at a small fraction of the link speed on a long path | Receive window or buffer too small (`SO_RCVBUF` set by hand), or window scaling stripped by a middlebox | Remove manual buffer settings, check `wscale` in `ss -ti`, compute the bandwidth-delay product |
| A pooled connection is slow after each idle period | `tcp_slow_start_after_idle` resets `cwnd` | Set it to 0 for trusted internal paths, or send small keepalive traffic |
| Listener shows `Recv-Q` near `Send-Q`, clients connect slowly | The application does not call `accept` fast enough | Unblock the event loop, raise the backlog and `somaxconn`, add workers |

## Production checklist

- Set a **connect timeout** in every client (about 1 to 5 seconds inside a region). Do not rely on the kernel's two minutes.
- Set **read and write deadlines** as well. TCP itself never times out an idle, healthy-looking connection.
- **Close on end of stream**, in every code path, and count open sockets per state in monitoring (`ss -s`, or the `node_sockstat_TCP_tw` and `node_sockstat_TCP_inuse` metrics of `node_exporter`).
- Alert on `CLOSE-WAIT` count, `ListenOverflows`, `ListenDrops` and retransmission rate (`TcpRetransSegs / TcpOutSegs` from `nstat` or `/proc/net/snmp`).
- Use **one write per message**, or set `TCP_NODELAY`. Know your runtime's default (Go on, Node.js `http` on, Node.js `net` and Python off).
- Enable **keepalive** on long-lived connections with idle shorter than the shortest idle timeout on the path: for example `TCP_KEEPIDLE=30`, `TCP_KEEPINTVL=10`, `TCP_KEEPCNT=3`.
- Reuse connections with a **pool** or keep-alive, and size it by the expected concurrency, not by request rate.
- Leave **receive and send buffer sizes** to the kernel unless you measured a need. `setsockopt(SO_RCVBUF)` disables autotuning.
- Listen with a **backlog** of at least 511 and make sure `net.core.somaxconn` is at least as large. Check `ss -ltn` on the listener.
- Keep `net.ipv4.tcp_syncookies=1` as protection, and investigate when it triggers.
- For long lossy paths, compare congestion control algorithms (`cubic`, `bbr`) with real traffic before changing the default.
- Record `ss -ti` for a problem connection (`rto`, `rtt`, `cwnd`, `retrans`, `snd_wnd`, `rcv_wnd`) before restarting anything. It explains most performance cases.
- In containers and Kubernetes, remember that sockets belong to the network namespace of the pod. Run `ss` inside it (`nsenter -t <pid> -n ss -tan`).

## Exercises

1. **Read the states.** Run `ss -tan | awk 'NR>1 {print $1}' | sort | uniq -c` on a machine that serves traffic, and interpret each state with the table above. Then run `ss -s`. Which count would you alert on?
2. **Watch a handshake and a close.** Run `sudo tcpdump -i lo -nn -S 'tcp port 8080'` in one terminal and a tiny server on port 8080 in another (`python3 -m http.server 8080 --bind 127.0.0.1`). Make one request with `curl -s 127.0.0.1:8080/ >/dev/null`. Match each line to the figure in this chapter: find the SYN, SYN-ACK, the first data segment, and both FINs. Find the ISNs and check that each acknowledgment number equals the other side's number plus the length.
3. **Change the example.** In `half-close`, make the client call `close()` instead of `shutdown`. What does the server see, and what does the client read? Predict first, then run it. Then make the server write to the client after the client's half-close and ask for a second response: what happens?
4. **Trigger the stall on purpose.** In `nagle-delayed-ack`, send the 10 bytes with a single write and compare the timings with Nagle on. Then send three 3-byte writes and see whether the pattern changes. Explain the numbers.
5. **Exhaust the ephemeral ports.** Run a server that closes each connection after accepting. Set `sudo sysctl -w net.ipv4.ip_local_port_range="40000 40099"` (100 ports) and write a client that connects in a loop without reusing connections. Predict how many connections succeed before `EADDRNOTAVAIL`, then run it and count with `ss -tan state time-wait`. Restore the range afterward. Repeat with `tcp_tw_reuse=1`.
6. **Implement congestion windows.** Write a small simulator in a language of your choice that prints `cwnd` per round trip for Reno with a single loss at round 8 (fast retransmit) and for CUBIC with `C = 0.4` and `beta = 0.7`. Check that your CUBIC values match the table in this chapter for `W_max = 100`.

Practice elsewhere in the course:

- [Lesson 14.04, socket deadlines](../../tracks/node/14-networking/04-socket-deadlines/README.md) applies connect, read and idle timeouts.
- [Lesson 14.03, connection pool](../../tracks/node/14-networking/03-connection-pool/README.md) reuses connections and handles stale ones.
- [Lesson 14.05, TCP proxy](../../tracks/node/14-networking/05-tcp-proxy/README.md) forwards bytes with backpressure and half-close.
- [Project: reverse proxy](../../projects/reverse-proxy/README.md) needs every topic in this chapter: connect timeouts, half-close, pooled upstream connections.
- [Project: Redis server](../../projects/redis-server/README.md) and [project: WebSocket server](../../projects/websocket-server/README.md) implement protocols on raw TCP sockets.

## Check yourself

<details>
<summary>A client's second small write is delayed by about 40 ms. What two mechanisms cause it, and what are two ways to remove it?</summary>

Nagle's algorithm holds the second small write on the client while the first is unacknowledged. The server, which has only half of the request, delays its ACK by up to 40 ms on Linux. The client sends the second write when the ACK arrives. Remove it by sending the request with one write (or `writev`), or by setting `TCP_NODELAY` on the client socket.
</details>

<details>
<summary>Which side of a connection holds the TIME_WAIT state, and why is that not always the client?</summary>

The side that closes first enters `TIME_WAIT` after it acknowledges the peer's FIN (RFC 9293, section 3.6.1). If a server closes the connection after each response, the server holds it. The 1,000-connection output in this chapter shows the listener holding all of them.
</details>

<details>
<summary>A server closes a socket while the client is still sending a request body. Why does the client see ECONNRESET, and why might it lose the response?</summary>

The server's receive buffer holds data it never read. Closing with unread data makes the kernel send RST instead of FIN (RFC 9293, section 3.6.1). On the client, the RST discards data that had arrived but not yet been read, including a response the server sent just before closing. The server should read and discard the rest of the body, or half-close and wait for the client to finish.
</details>

<details>
<summary>How long does the kernel take to give up on a write to a peer that has silently disappeared, and how do you shorten it?</summary>

About 15 minutes on Linux: `tcp_retries2` = 15 with exponential backoff from 200 ms gives at least 924.6 seconds. Shorten it with an application deadline, `TCP_USER_TIMEOUT` on the socket, or by keeping keepalive probes active so that the dead peer is found while the connection is idle.
</details>

<details>
<summary>Why does a new connection transfer 1 MB in at least seven round trips on an empty 10 Gbit/s network?</summary>

The congestion window starts at 10 segments and doubles each round trip in slow start: 10, 20, 40, 80, 160, 320, 640. The cumulative data is about 920 KB after six round trips and 1,854 KB after seven. The window, not the bandwidth, limits the transfer until the window is large, so the time depends on the RTT.
</details>

<details>
<summary>What do Recv-Q and Send-Q mean for a socket in LISTEN state, and how does that differ from an ESTAB socket?</summary>

For a listener, `Recv-Q` is the number of connections in the accept queue waiting for `accept`, and `Send-Q` is the maximum accept queue size (the backlog, capped by `somaxconn`). For an `ESTAB` socket, `Recv-Q` is the bytes received and not yet read by the application, and `Send-Q` is the bytes sent and not yet acknowledged.
</details>

<details>
<summary>An engineer sets net.ipv4.tcp_fin_timeout to 10 to shorten TIME_WAIT. Does it work?</summary>

No. `tcp_fin_timeout` limits how long an orphaned socket stays in `FIN-WAIT-2`. The `TIME_WAIT` duration is a kernel constant of 60 seconds on Linux. To reduce the number of `TIME_WAIT` sockets, reuse connections, or let the peer close first.
</details>

<details>
<summary>Why does a connect to a closed port fail in microseconds, and a connect to a port behind a dropping firewall take minutes?</summary>

A host with no listener answers the SYN with a RST, and the client gets `ECONNREFUSED` after one round trip. A firewall that drops packets produces no answer, so the client retransmits the SYN with doubling intervals and reports `ETIMEDOUT` only after the retry budget (about 2 minutes by default) is used up.
</details>

## References

Specifications:

- [RFC 9293: Transmission Control Protocol (TCP)](https://www.rfc-editor.org/rfc/rfc9293), August 2022. Sections 3.1 (header), 3.3.2 (state machine), 3.4 (sequence numbers), 3.5 (handshake, reset generation), 3.6 (closing, half-close, `TIME-WAIT`), 3.7.4 (Nagle), 3.8 (retransmission, congestion control, keep-alive, window management, delayed ACK), 3.10.7 (segment arrival).
- [RFC 6298: Computing TCP's Retransmission Timer](https://www.rfc-editor.org/rfc/rfc6298)
- [RFC 5681: TCP Congestion Control](https://www.rfc-editor.org/rfc/rfc5681) and [RFC 6928: Increasing TCP's Initial Window](https://www.rfc-editor.org/rfc/rfc6928)
- [RFC 9438: CUBIC for Fast and Long-Distance Networks](https://www.rfc-editor.org/rfc/rfc9438)
- [draft-ietf-ccwg-bbr: BBR Congestion Control](https://datatracker.ietf.org/doc/draft-ietf-ccwg-bbr/) (Internet-Draft, work in progress)
- [RFC 2018: TCP Selective Acknowledgment Options](https://www.rfc-editor.org/rfc/rfc2018) and [RFC 8985: The RACK-TLP Loss Detection Algorithm](https://www.rfc-editor.org/rfc/rfc8985)
- [RFC 7323: TCP Extensions for High Performance](https://www.rfc-editor.org/rfc/rfc7323) (window scale, timestamps, PAWS)
- [RFC 6528: Defending against Sequence Number Attacks](https://www.rfc-editor.org/rfc/rfc6528) and [RFC 5961: Improving TCP's Robustness to Blind In-Window Attacks](https://www.rfc-editor.org/rfc/rfc5961)
- [RFC 6191: Reducing the TIME-WAIT State Using TCP Timestamps](https://www.rfc-editor.org/rfc/rfc6191)
- [RFC 4987: TCP SYN Flooding Attacks and Common Mitigations](https://www.rfc-editor.org/rfc/rfc4987)
- [RFC 896: Congestion Control in IP/TCP Internetworks](https://www.rfc-editor.org/rfc/rfc896) (Nagle's algorithm) and [RFC 5482: TCP User Timeout Option](https://www.rfc-editor.org/rfc/rfc5482)

Documentation:

- [Linux kernel: IP sysctl, TCP variables](https://docs.kernel.org/networking/ip-sysctl.html) (`tcp_tw_reuse`, `tcp_retries2`, `tcp_syncookies`, `tcp_keepalive_*`, `tcp_rto_min_us`, `tcp_max_syn_backlog`)
- [`tcp(7)`](https://man7.org/linux/man-pages/man7/tcp.7.html) and [`ss(8)`](https://man7.org/linux/man-pages/man8/ss.8.html), Linux man pages
- [Node.js `net`](https://nodejs.org/docs/latest-v22.x/api/net.html), [Python `socket`](https://docs.python.org/3.12/library/socket.html) and [Go `net`](https://pkg.go.dev/net)

Books and articles:

- W. Richard Stevens, Gary Wright, *TCP/IP Illustrated, Volume 1*, 2nd edition (Kevin Fall, Stevens), Addison-Wesley, 2011. The reference text on the protocol's behavior.
- Van Jacobson, "Congestion Avoidance and Control", SIGCOMM 1988. The origin of slow start and congestion avoidance.
- Cardwell et al., "BBR: Congestion-Based Congestion Control", ACM Queue, 2016.
