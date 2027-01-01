package lesson

import (
	"errors"
	"time"
)

const (
	TypeA     uint16 = 1
	TypeCNAME uint16 = 5
	TypeAAAA  uint16 = 28
)

var (
	ErrTimeout   = errors.New("dns: timeout")
	ErrMalformed = errors.New("dns: malformed message")
)

type Question struct {
	Name string
	Type uint16
}

// Record is one answer. Data is the dotted quad for A, eight 4-digit hex groups for AAAA,
// the target name for CNAME, and lowercase hex of the raw rdata for any other type.
type Record struct {
	Name string
	Type uint16
	TTL  uint32
	Data string
}

type Response struct {
	ID        uint16
	QR        bool
	Opcode    int
	AA        bool
	TC        bool
	RD        bool
	RA        bool
	RCode     int
	Questions []Question
	Answers   []Record
}

func EncodeName(name string) ([]byte, error) {
	panic("TODO: EncodeName")
}

func BuildQuery(id uint16, name string, qtype uint16, rd bool) ([]byte, error) {
	panic("TODO: BuildQuery")
}

func DecodeResponse(buf []byte) (*Response, error) {
	panic("TODO: DecodeResponse")
}

func AddressesFor(resp *Response, name string, qtype uint16) []string {
	panic("TODO: AddressesFor")
}

func Resolve(addr string, id uint16, name string, qtype uint16, timeout time.Duration) (*Response, error) {
	panic("TODO: Resolve")
}
