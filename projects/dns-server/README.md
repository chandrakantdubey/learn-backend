# Authoritative DNS server (UDP, raw bytes)

Build a DNS server that answers queries from a zone you define. You encode and decode the binary message format by hand, including **name compression**, and serve it over UDP. At the end, Node's own resolver (backed by c-ares) can query your server.

## Background

A DNS message has a 12-byte header, then four sections: questions, answers, authority, additional.

```text
Header (all fields big-endian, 16 bits each)
  ID | flags | QDCOUNT | ANCOUNT | NSCOUNT | ARCOUNT

flags:  QR(1) OPCODE(4) AA(1) TC(1) RD(1) RA(1) Z(3) RCODE(4)
        bit 15 = QR ... bit 0 = lowest RCODE bit

Question:   QNAME  QTYPE(2)  QCLASS(2)
Record:     NAME   TYPE(2)   CLASS(2)  TTL(4)  RDLENGTH(2)  RDATA
```

**Names** are sequences of length-prefixed labels ended by a zero byte: `www.example.com` is `03 www 07 example 03 com 00`. Each label is at most 63 bytes, the whole name at most 255.

**Compression.** To save space a name (or the tail of one) may be replaced by a 2-byte pointer: the top two bits are `11` and the remaining 14 bits are an offset from the start of the message. So `C0 0C` means "the name that starts at byte 12", the first question name. A name is a run of labels optionally ending in a pointer. Pointers may point only backwards in practice, but a hostile packet can loop (`C0 0C` located at offset 12), so decoders must guard against loops.

**Record types** you support: `A`=1 (4 bytes), `NS`=2 (name), `CNAME`=5 (name), `MX`=15 (2-byte preference + name), `TXT`=16 (one or more length-prefixed strings), `AAAA`=28 (16 bytes). Class `IN`=1.

**Response codes**: 0 NOERROR, 1 FORMERR (malformed), 3 NXDOMAIN (name does not exist), 4 NOTIMP (unsupported opcode), 5 REFUSED.

UDP DNS messages are limited to 512 bytes unless EDNS0 is used. If a response would be larger, set the `TC` (truncated) flag and send only the header and question; the client retries over TCP.

*Figure: a query is one UDP datagram. The server decodes the header and question, looks the name up in its zone, and answers with the same id and the matching records, or NXDOMAIN.*

```mermaid
sequenceDiagram
    participant R as Resolver
    participant S as DNS server (UDP)
    R->>S: id 0x1a2b, QR=0, question: api.example.test A
    S->>S: decode header + question, look up the zone
    alt name exists
        S-->>R: id 0x1a2b, QR=1, AA=1, answer: A 192.0.2.10, TTL 300
    else unknown name in our zone
        S-->>R: id 0x1a2b, RCODE=3 NXDOMAIN
    end
```

## What to build

Node.js: edit `node/starter/index.mjs` (`npm run project -- dns-server`).

1. `encodeName(name)`: labels to bytes. Accepts a trailing dot; `''` and `'.'` are the root (a single `0` byte). Throw `DnsError` for an empty label (`a..b`), a label over 63 bytes, a name over 255 bytes.
2. `decodeName(buf, offset)` returns `{ name, next }`. `name` has no trailing dot (root is `''`). `next` is the offset just after the name **in the original position** (after the first pointer, not after where it jumped). Follow compression pointers; throw `DnsError` on a pointer loop, an out-of-range offset, a label running past the end of the buffer, or the reserved label types (`01`, `10` high bits).
3. `parseMessage(buf)` returns `{ id, flags: { qr, opcode, aa, tc, rd, ra, rcode }, questions: [{ name, type, class }], answers: [{ name, type, class, ttl, data }] }` (authority and additional records are skipped but must be bounds-checked). `data` by type: `A` dotted quad; `AAAA` eight hex groups without leading zeros and without `::` (for example `2001:db8:0:0:0:0:0:1`); `CNAME`/`NS` a name; `MX` `{ preference, exchange }`; `TXT` an array of strings; other types a Buffer. Throw `DnsError` if the packet is shorter than the counts claim.
4. `buildMessage({ id, flags, questions, answers })` returns a Buffer. Missing flags default to 0. Use **name compression**: whenever a name, or a suffix of a name, was already written earlier in the message, write a pointer instead. Names inside `CNAME`/`NS`/`MX` data are compressed too. `AAAA` input may use `::` shorthand.
5. `createDnsServer({ zone })` returns a `dgram` socket (`udp4`; the caller binds it). `zone` is an array of `{ name, type: 'A'|..., ttl, data }`. For each query:
   - Not parseable but at least 2 bytes long: reply `FORMERR` with the same id. Shorter: drop it.
   - More or fewer than one question, or `QR` set (it's a response): `FORMERR` / drop respectively (a message with `QR=1` is dropped).
   - Opcode other than 0: `NOTIMP`. Class other than `IN`: `REFUSED`.
   - Name matching is case-insensitive. Replies set `QR`, `AA`, copy `RD`, clear `RA`, echo the question.
   - Name does not exist in the zone: `NXDOMAIN`. Name exists but has no record of the type (and no CNAME): `NOERROR` with zero answers.
   - If the name has a `CNAME` and the query is not for `CNAME`: answer with the CNAME record, then follow the target while it exists in the zone (at most 8 hops), adding records of the queried type. Query type `ANY` (255) returns every record at the name.
   - If the encoded response exceeds 512 bytes: set `TC` and send only header and question.

*Figure: name compression: a name that already appeared in the message is replaced by a 2-byte pointer to its first occurrence, which keeps answers small.*

```mermaid
flowchart LR
    Q["question at offset 12:<br>3 api 7 example 4 test 0"] --> A1["answer 1 name:<br>pointer 0xC00C (offset 12)"]
    Q --> A2["answer 2 name:<br>3 www + pointer to 'example.test'"]
```

## Check it with a real resolver

```js
import dns from 'node:dns';
const resolver = new dns.promises.Resolver();
resolver.setServers(['127.0.0.1:5353']);
console.log(await resolver.resolveMx('example.com'));
```

Or `dig @127.0.0.1 -p 5353 example.com MX` if you have `dig`.

## Tips

- Use `buf.readUInt16BE`, `buf.readUInt32BE` and bounds-check before each read; a short packet must throw `DnsError`, never `RangeError`.
- Build the message into one growing byte array so you know the current offset for compression pointers. Patch each `RDLENGTH` after writing its data.
- Only offsets below `0x4000` can be pointer targets.
- RFC 1035 sections 3 and 4 are the reference: [RFC 1035](https://www.rfc-editor.org/rfc/rfc1035.html).

## Stretch goals

TCP listener (2-byte length prefix), wildcard records (`*.example.com`), `SOA`/authority section for NXDOMAIN, EDNS0 (OPT record, 4096-byte payloads), a caching forwarder.
