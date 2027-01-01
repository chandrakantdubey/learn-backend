// Package dnsserver is an authoritative DNS server over UDP with hand-written
// message encoding and decoding.
package dnsserver

import (
	"context"
	"fmt"
	"net"
)

// DNSError reports a malformed name or message.
type DNSError struct{ Msg string }

func (e *DNSError) Error() string { return "dns: " + e.Msg }

func dnsErr(format string, args ...any) error {
	return &DNSError{Msg: fmt.Sprintf(format, args...)}
}

// Record types.
const (
	TypeA     uint16 = 1
	TypeNS    uint16 = 2
	TypeCNAME uint16 = 5
	TypeMX    uint16 = 15
	TypeTXT   uint16 = 16
	TypeAAAA  uint16 = 28
	TypeANY   uint16 = 255
)

// ClassIN is the Internet class.
const ClassIN uint16 = 1

// TypeByName maps zone type names to type codes.
var TypeByName = map[string]uint16{
	"A": TypeA, "NS": TypeNS, "CNAME": TypeCNAME, "MX": TypeMX,
	"TXT": TypeTXT, "AAAA": TypeAAAA, "ANY": TypeANY,
}

const (
	maxUDP  = 512
	maxHops = 8
)

// Flags are the header flag fields.
type Flags struct {
	QR, Opcode, AA, TC, RD, RA, RCode int
}

// Question is one entry of the question section.
type Question struct {
	Name  string
	Type  uint16
	Class uint16
}

// MX is the data of an MX record.
type MX struct {
	Preference uint16
	Exchange   string
}

// Record is a resource record. Data depends on Type:
// A, AAAA, CNAME, NS: string; MX: MX; TXT: []string; other types: []byte.
type Record struct {
	Name  string
	Type  uint16
	Class uint16
	TTL   uint32
	Data  any
}

// Message is a DNS message. Authority and additional sections are not kept.
type Message struct {
	ID        uint16
	Flags     Flags
	Questions []Question
	Answers   []Record
}

// ZoneRecord is one record of the zone. Type is a name such as "A" or "MX".
// Data has the same shape as Record.Data.
type ZoneRecord struct {
	Name string
	Type string
	TTL  uint32
	Data any
}

// EncodeName encodes a dotted name as length-prefixed labels ending in a zero byte.
func EncodeName(name string) ([]byte, error) {
	panic("TODO: EncodeName")
}

// DecodeName reads a possibly compressed name at offset. next is the offset just
// after the name at its original position.
func DecodeName(buf []byte, offset int) (name string, next int, err error) {
	panic("TODO: DecodeName")
}

// ParseMessage decodes a message. Authority and additional records are
// bounds-checked and skipped.
func ParseMessage(buf []byte) (*Message, error) {
	panic("TODO: ParseMessage")
}

// BuildMessage encodes m with name compression. Names inside CNAME, NS and MX
// data are compressed too.
func BuildMessage(m Message) ([]byte, error) {
	panic("TODO: BuildMessage")
}

// Serve answers DNS queries arriving on conn from zone until ctx is cancelled
// or conn fails. It closes conn before returning.
func Serve(ctx context.Context, conn net.PacketConn, zone []ZoneRecord) error {
	panic("TODO: Serve")
}
