# DNS server in Python

Specification: [../README.md](../README.md). The specification's "What to build" section uses JavaScript names; this page maps them to Python.

```bash
npm run project -- dns-server --lang python              # against your starter
npm run project -- dns-server --lang python --reference  # against the reference
```

Edit `starter/dns_server.py`. The dataclasses, `DnsError`, constants and the `DnsServer` socket loop are provided. You write the four codec functions and `create_dns_server`.

## API

| Specification (JavaScript) | Python |
|---|---|
| `encodeName(name) -> Buffer` | `encode_name(name) -> bytes` |
| `decodeName(buf, offset) -> { name, next }` | `decode_name(buf, offset) -> (name, next)` |
| `parseMessage(buf)` | `parse_message(buf) -> Message` |
| `buildMessage(msg)` | `build_message(msg: Message) -> bytes` |
| `createDnsServer({ zone })` (unbound `dgram` socket) | `create_dns_server(zone, host="127.0.0.1", port=0) -> DnsServer` (already bound and running) |
| `DnsError` | `DnsError` |
| `class` field | `cls` attribute (`class` is a keyword) |

Types (all `@dataclass`):

```python
Flags(qr=0, opcode=0, aa=0, tc=0, rd=0, ra=0, rcode=0)
Question(name, type, cls=1)
MX(preference, exchange)
Record(name, type, ttl=0, data=b"", cls=1)
Message(id, flags=Flags(), questions=[], answers=[])
ZoneRecord(name, type, ttl, data)      # type is a name: "A", "MX", ...
```

`Record.data` by type: `A`, `AAAA`, `CNAME`, `NS` are `str`; `MX` is `MX`; `TXT` is `list[str]`; any other type is `bytes`. `TYPES` maps type names to codes (`{"A": 1, ...}`); `MAX_UDP = 512`, `MAX_HOPS = 8`.

`DnsServer(handler, host, port)` is provided. It binds a UDP socket, calls `handler(datagram: bytes) -> bytes | None` for each packet from a thread, sends any returned bytes back to the sender, and ignores exceptions the handler raises. `address` gives `(host, port)`; `close()` stops it (also usable as a context manager). Your `create_dns_server` builds the handler from `zone` and returns `DnsServer(handler, host, port)`.

## Notes

- Use `struct.pack`/`struct.unpack_from` with `!` (network byte order). `struct.error` and `IndexError` must never escape: check lengths first or convert them to `DnsError`.
- Build the message in a `bytearray` so `len(buf)` is the current offset for compression pointers. Keep a dict from lowercase suffix to first offset, and only record offsets below `0x4000`.
- Format `AAAA` data with `ipaddress.IPv6Address` to parse `::` shorthand, and print it as eight hex groups without `::` (`2001:db8:0:0:0:0:0:1`).
- The tests send raw UDP datagrams with `socket` and compare the bytes, so they do not depend on an installed resolver.
