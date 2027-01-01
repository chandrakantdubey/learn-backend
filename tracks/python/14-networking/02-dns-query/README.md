# DNS query encoder and response decoder

Resolving a name needs no library: send one UDP datagram to a DNS server and parse the datagram that comes back. The work is in the byte layout. Names are length-prefixed and compressed with pointers, and every byte of a reply comes from a server you do not control, so the decoder must reject truncated data and pointer loops instead of reading past the buffer or spinning forever.

## Concepts

DNS over UDP is one datagram out and one datagram back. Both use the same layout (RFC 1035): a 12-byte header, then sections.

```text
 0                   16                  32
 +-------------------+-------------------+
 | ID                | flags             |
 +-------------------+-------------------+
 | QDCOUNT           | ANCOUNT           |
 +-------------------+-------------------+
 | NSCOUNT           | ARCOUNT           |
 +-------------------+-------------------+
 | question: QNAME, QTYPE (2), QCLASS (2) |
 | answers: NAME, TYPE (2), CLASS (2),     |
 |          TTL (4), RDLENGTH (2), RDATA   |
 +-----------------------------------------+

flags (16 bits, high to low):
 QR(1) OPCODE(4) AA(1) TC(1) RD(1) | RA(1) Z(3) RCODE(4)
```

All integers are big-endian. A query has `QR=0`, usually `RD=1` ("recursion desired"), one question and no records. A response copies the ID and usually the question, sets `QR=1`, and adds answers.

- **QNAME** is a sequence of labels, each a length byte (0 to 63) followed by that many bytes, ended by a zero byte. `example.com` is `07 example 03 com 00`. The whole encoded name is at most 255 bytes.
- **Compression.** A length byte whose top two bits are `11` starts a 2-byte pointer: the low 14 bits are an offset from the start of the message where the name continues. Answers usually use `C0 0C` (offset 12, the question's name). A name can be some labels followed by a pointer, and a pointer can lead to another pointer. Labels starting with `01` or `10` are reserved and invalid.
- **Pointer loops.** A hostile server can point a name at itself. The rule in this lesson: a pointer must point strictly before its own position. Any chain of such pointers ends.
- **RCODE**: 0 no error, 1 format error, 2 server failure, 3 NXDOMAIN (the name does not exist), 5 refused. An error response is a valid message with no answers, not an exception.
- **Record types** used here: A = 1 (4 bytes, IPv4), CNAME = 5 (RDATA is a name, which may use pointers), AAAA = 28 (16 bytes, IPv6). The CNAME chain is in the answer section in order, followed by the address records of the final name.
- **Matching replies.** UDP has no connection, so anyone can send a datagram to your socket. A client accepts a reply only if it comes from the server's address and port and carries the query's ID. A client must also give up after a timeout, because datagrams get lost.

## Your task

Edit `exercise.py`. Names are plain `str` values such as `"example.com"`. Functions that reject input raise `ValueError` (`MalformedMessage`, a subclass, is provided for bad wire data).

`encode_name(name) -> bytes`

- `"example.com"` gives `b"\x07example\x03com\x00"`. One trailing dot is allowed and ignored. `""` and `"."` give `b"\x00"`.
- Raises `ValueError` for an empty label (`a..b`, `.a`), a label over 63 bytes, a non-ASCII name, or an encoding over 255 bytes (exactly 255 is valid).

`build_query(id, name, type="A", rd=True) -> bytes`: the header (`id`, flags `0x0100` when `rd`, otherwise `0`; QDCOUNT 1; the other counts 0), the encoded name, the type code and class IN (1).

- `type` is `"A"`, `"AAAA"` or `"CNAME"`. Anything else raises `ValueError`. `id` must be an `int` from 0 to 65535 or it raises `ValueError`.
- Names are not lowercased.

`decode_response(buf) -> dict`:

```python
{"id": int, "qr": bool, "opcode": int, "aa": bool, "tc": bool, "rd": bool, "ra": bool, "rcode": int,
 "questions": [{"name": str, "type": str | int}],
 "answers": [{"name": str, "type": str | int, "ttl": int, "data": str}]}
```

- `type` is `"A"`, `"CNAME"` or `"AAAA"`, or the number for any other type. Names are joined with dots, with no trailing dot, and keep their case.
- `data`: A is a dotted quad (`"93.184.216.34"`). AAAA is eight 4-digit lowercase hex groups joined by `:` with no shortening (`"2001:0db8:0000:0000:0000:0000:0000:0001"`). CNAME is the target name, decoded with compression. Other types: lowercase hex of the RDATA.
- `ttl` is unsigned (up to 4294967295).
- Read QDCOUNT questions, then ANCOUNT answers. Ignore the authority and additional sections.
- A query decodes too (`qr` is `False`).
- Raises `MalformedMessage` when: the buffer is shorter than the header, any part is cut off (every proper prefix of a valid message must fail), a label or RDLENGTH runs past the end, a pointer does not point strictly backwards (this covers self-pointers, loops and forward pointers), a label starts with bits `01` or `10`, a decoded name exceeds 255 bytes, an A record's RDLENGTH is not 4, an AAAA record's is not 16, or a CNAME's name extends past its RDATA.

`addresses_for(response, name, type="A") -> list[str]` returns the `data` of every answer of `type` for `name` after following CNAME records from `name`. Comparison ignores case and one trailing dot. It must terminate when CNAMEs form a loop (it then returns whatever matches the last name reached, possibly `[]`). Unknown names give `[]`.

`resolve(port, name, type="A", id=None, host="127.0.0.1", timeout=2.0) -> dict` returns the decoded response.

- Use a UDP `socket`. Send `build_query(id, name, type)` with RD set. If `id` is `None`, pick a random one.
- Ignore datagrams that come from another address or port, whose first two bytes are not `id`, or whose `qr` flag is false. Keep waiting.
- A matching datagram that fails to decode raises that error. A response with an error RCODE (such as NXDOMAIN) is returned normally.
- If nothing valid arrives within `timeout` seconds in total (not per datagram), raise `TimeoutError`.
- An invalid name or type raises `ValueError` without sending anything. The socket is closed on every outcome.

## Run

```bash
npm run py -- check 14.02
```

The tests start a fake DNS server on `127.0.0.1` with a random port. Nothing touches the real network.

## Going deeper

Same lesson in [Node.js](../../../node/14-networking/02-dns-query/README.md) and [Go](../../../go/14-networking/02-dns-query/README.md). Handbook part: [Networking](../../../../curriculum/networking/README.md).
