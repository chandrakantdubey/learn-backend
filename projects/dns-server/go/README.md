# DNS server in Go

Specification: [../README.md](../README.md). The specification's "What to build" section uses JavaScript names; this page maps them to Go.

```bash
npm run project -- dns-server --lang go              # against your starter
npm run project -- dns-server --lang go --reference  # against the reference
```

Edit `starter/dns.go` (package `dnsserver`). The types, constants and `DNSError` are provided. You write the codec functions and `Serve`. Use only the standard library; `golang.org/x/net/dns/dnsmessage` is not available and is not the point.

## API

```go
type DNSError struct{ Msg string }       // implements error

const (TypeA, TypeNS, TypeCNAME, TypeMX, TypeTXT, TypeAAAA, TypeANY uint16 = ...)
const ClassIN uint16 = 1
var TypeByName map[string]uint16

type Flags struct{ QR, Opcode, AA, TC, RD, RA, RCode int }
type Question struct{ Name string; Type, Class uint16 }
type MX struct{ Preference uint16; Exchange string }
type Record struct{ Name string; Type, Class uint16; TTL uint32; Data any }
type Message struct{ ID uint16; Flags Flags; Questions []Question; Answers []Record }
type ZoneRecord struct{ Name, Type string; TTL uint32; Data any }

func EncodeName(name string) ([]byte, error)
func DecodeName(buf []byte, offset int) (name string, next int, err error)
func ParseMessage(buf []byte) (*Message, error)
func BuildMessage(m Message) ([]byte, error)
func Serve(ctx context.Context, conn net.PacketConn, zone []ZoneRecord) error
```

| Specification (JavaScript) | Go |
|---|---|
| `throw DnsError` | return `*DNSError` (use `dnsErr(format, ...)`) |
| `decodeName` returns `{ name, next }` | returns `(name, next, err)` |
| `createDnsServer({ zone })` returns an unbound socket | `Serve(ctx, conn, zone)` runs on a `net.PacketConn` that the caller opened |
| `class` | `Class` |
| Buffer data for unknown types | `[]byte` |

`Record.Data` by type: `A`, `AAAA`, `CNAME`, `NS` are `string`; `MX` is `MX`; `TXT` is `[]string`; any other type is `[]byte`. `BuildMessage` returns an error for data of the wrong type or an invalid address.

`Serve` reads datagrams until `ctx` is cancelled or the connection fails, answers each one from `zone`, and closes `conn` before it returns. Cancellation has to interrupt a blocked read: close the connection from a goroutine that waits on `ctx.Done()`, or use read deadlines. It returns `nil` on cancellation.

## Notes

- Use `encoding/binary.BigEndian` and check lengths before every read. A malformed packet returns `*DNSError`; it must never panic (`slice bounds out of range`).
- Keep a `map[string]int` from lowercase suffix to offset for compression, and record only offsets below `0x4000`.
- Parse `AAAA` input with `net.ParseIP` or `net/netip`, and print it as eight hex groups without `::`.
- Each request can be handled in the read loop: the work is small. Copy the datagram before handing it to a goroutine, because the read buffer is reused.
- The tests include a real resolver check: `net.Resolver{PreferGo: true, Dial: ...}` pointed at your server, plus raw UDP for the wire-level cases.
