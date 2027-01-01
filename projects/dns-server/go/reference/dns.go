// Package dnsserver is an authoritative DNS server over UDP with hand-written
// message encoding and decoding.
package dnsserver

import (
	"context"
	"encoding/binary"
	"errors"
	"fmt"
	"net"
	"net/netip"
	"strconv"
	"strings"
	"time"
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

func labelsOf(name string) []string {
	name = strings.TrimSuffix(name, ".")
	if name == "" {
		return nil
	}
	return strings.Split(name, ".")
}

func checkLabels(labels []string) error {
	total := 1
	for _, l := range labels {
		switch {
		case len(l) == 0:
			return dnsErr("empty label")
		case len(l) > 63:
			return dnsErr("label too long")
		}
		total += len(l) + 1
	}
	if total > 255 {
		return dnsErr("name too long")
	}
	return nil
}

// EncodeName encodes a dotted name as length-prefixed labels ending in a zero byte.
func EncodeName(name string) ([]byte, error) {
	labels := labelsOf(name)
	if err := checkLabels(labels); err != nil {
		return nil, err
	}
	var out []byte
	for _, l := range labels {
		out = append(out, byte(len(l)))
		out = append(out, l...)
	}
	return append(out, 0), nil
}

// DecodeName reads a possibly compressed name at offset. next is the offset just
// after the name at its original position.
func DecodeName(buf []byte, offset int) (name string, next int, err error) {
	var labels []string
	pos := offset
	next = -1
	jumps := 0
	total := 0
	for {
		if pos < 0 || pos >= len(buf) {
			return "", 0, dnsErr("name runs past end of message")
		}
		length := int(buf[pos])
		if length == 0 {
			if next == -1 {
				next = pos + 1
			}
			break
		}
		switch length & 0xc0 {
		case 0xc0:
			if pos+1 >= len(buf) {
				return "", 0, dnsErr("truncated pointer")
			}
			target := (length&0x3f)<<8 | int(buf[pos+1])
			if next == -1 {
				next = pos + 2
			}
			jumps++
			if jumps > 64 || target >= len(buf) {
				return "", 0, dnsErr("bad compression pointer")
			}
			pos = target
			continue
		case 0:
		default:
			return "", 0, dnsErr("reserved label type")
		}
		if pos+1+length > len(buf) {
			return "", 0, dnsErr("label runs past end of message")
		}
		total += length + 1
		if total > 255 {
			return "", 0, dnsErr("name too long")
		}
		labels = append(labels, string(buf[pos+1:pos+1+length]))
		pos += 1 + length
	}
	return strings.Join(labels, "."), next, nil
}

// ParseMessage decodes a message. Authority and additional records are
// bounds-checked and skipped.
func ParseMessage(buf []byte) (*Message, error) {
	if len(buf) < 12 {
		return nil, dnsErr("message shorter than header")
	}
	bits := binary.BigEndian.Uint16(buf[2:])
	m := &Message{
		ID: binary.BigEndian.Uint16(buf),
		Flags: Flags{
			QR:     int(bits>>15) & 1,
			Opcode: int(bits>>11) & 0xf,
			AA:     int(bits>>10) & 1,
			TC:     int(bits>>9) & 1,
			RD:     int(bits>>8) & 1,
			RA:     int(bits>>7) & 1,
			RCode:  int(bits) & 0xf,
		},
	}
	qd := int(binary.BigEndian.Uint16(buf[4:]))
	an := int(binary.BigEndian.Uint16(buf[6:]))
	ns := int(binary.BigEndian.Uint16(buf[8:]))
	ar := int(binary.BigEndian.Uint16(buf[10:]))
	pos := 12

	for i := 0; i < qd; i++ {
		name, next, err := DecodeName(buf, pos)
		if err != nil {
			return nil, err
		}
		pos = next
		if pos+4 > len(buf) {
			return nil, dnsErr("message truncated")
		}
		m.Questions = append(m.Questions, Question{name, binary.BigEndian.Uint16(buf[pos:]), binary.BigEndian.Uint16(buf[pos+2:])})
		pos += 4
	}

	readRecord := func() (Record, error) {
		name, next, err := DecodeName(buf, pos)
		if err != nil {
			return Record{}, err
		}
		pos = next
		if pos+10 > len(buf) {
			return Record{}, dnsErr("message truncated")
		}
		r := Record{
			Name:  name,
			Type:  binary.BigEndian.Uint16(buf[pos:]),
			Class: binary.BigEndian.Uint16(buf[pos+2:]),
			TTL:   binary.BigEndian.Uint32(buf[pos+4:]),
		}
		rdlen := int(binary.BigEndian.Uint16(buf[pos+8:]))
		pos += 10
		if pos+rdlen > len(buf) {
			return Record{}, dnsErr("message truncated")
		}
		end := pos + rdlen
		switch r.Type {
		case TypeA:
			if rdlen != 4 {
				return Record{}, dnsErr("bad A length")
			}
			r.Data = fmt.Sprintf("%d.%d.%d.%d", buf[pos], buf[pos+1], buf[pos+2], buf[pos+3])
		case TypeAAAA:
			if rdlen != 16 {
				return Record{}, dnsErr("bad AAAA length")
			}
			groups := make([]string, 8)
			for i := range groups {
				groups[i] = strconv.FormatUint(uint64(binary.BigEndian.Uint16(buf[pos+2*i:])), 16)
			}
			r.Data = strings.Join(groups, ":")
		case TypeCNAME, TypeNS:
			n, _, err := DecodeName(buf, pos)
			if err != nil {
				return Record{}, err
			}
			r.Data = n
		case TypeMX:
			if rdlen < 3 {
				return Record{}, dnsErr("bad MX length")
			}
			n, _, err := DecodeName(buf, pos+2)
			if err != nil {
				return Record{}, err
			}
			r.Data = MX{binary.BigEndian.Uint16(buf[pos:]), n}
		case TypeTXT:
			strs := []string{}
			for p := pos; p < end; {
				n := int(buf[p])
				p++
				if p+n > end {
					return Record{}, dnsErr("bad TXT string")
				}
				strs = append(strs, string(buf[p:p+n]))
				p += n
			}
			r.Data = strs
		default:
			r.Data = append([]byte(nil), buf[pos:end]...)
		}
		pos = end
		return r, nil
	}

	for i := 0; i < an; i++ {
		r, err := readRecord()
		if err != nil {
			return nil, err
		}
		m.Answers = append(m.Answers, r)
	}
	for i := 0; i < ns+ar; i++ {
		if _, err := readRecord(); err != nil {
			return nil, err
		}
	}
	return m, nil
}

type builder struct {
	out   []byte
	names map[string]int // lowercase suffix -> offset
}

func (b *builder) u16(n int) { b.out = append(b.out, byte(n>>8), byte(n)) }

func (b *builder) name(name string) error {
	labels := labelsOf(name)
	if err := checkLabels(labels); err != nil {
		return err
	}
	for i := range labels {
		suffix := strings.ToLower(strings.Join(labels[i:], "."))
		if off, ok := b.names[suffix]; ok {
			b.u16(0xc000 | off)
			return nil
		}
		if len(b.out) < 0x4000 {
			b.names[suffix] = len(b.out)
		}
		b.out = append(b.out, byte(len(labels[i])))
		b.out = append(b.out, labels[i]...)
	}
	b.out = append(b.out, 0)
	return nil
}

func ipv4(text string) ([]byte, error) {
	parts := strings.Split(text, ".")
	if len(parts) != 4 {
		return nil, dnsErr("invalid IPv4 address %s", text)
	}
	out := make([]byte, 4)
	for i, p := range parts {
		n, err := strconv.Atoi(p)
		if err != nil || n < 0 || n > 255 || p[0] == '+' || p[0] == '-' {
			return nil, dnsErr("invalid IPv4 address %s", text)
		}
		out[i] = byte(n)
	}
	return out, nil
}

func ipv6(text string) ([]byte, error) {
	addr, err := netip.ParseAddr(text)
	if err != nil || !addr.Is6() {
		return nil, dnsErr("invalid IPv6 address %s", text)
	}
	b := addr.As16()
	return b[:], nil
}

// BuildMessage encodes m with name compression. Names inside CNAME, NS and MX
// data are compressed too.
func BuildMessage(m Message) ([]byte, error) {
	b := &builder{names: map[string]int{}}
	f := m.Flags
	b.u16(int(m.ID))
	b.u16(f.QR<<15 | f.Opcode<<11 | f.AA<<10 | f.TC<<9 | f.RD<<8 | f.RA<<7 | f.RCode)
	b.u16(len(m.Questions))
	b.u16(len(m.Answers))
	b.u16(0)
	b.u16(0)

	for _, q := range m.Questions {
		if err := b.name(q.Name); err != nil {
			return nil, err
		}
		b.u16(int(q.Type))
		b.u16(int(q.Class))
	}

	for _, a := range m.Answers {
		if err := b.name(a.Name); err != nil {
			return nil, err
		}
		b.u16(int(a.Type))
		b.u16(int(a.Class))
		b.out = binary.BigEndian.AppendUint32(b.out, a.TTL)
		lenAt := len(b.out)
		b.u16(0)
		if err := b.rdata(a); err != nil {
			return nil, err
		}
		binary.BigEndian.PutUint16(b.out[lenAt:], uint16(len(b.out)-lenAt-2))
	}
	return b.out, nil
}

func (b *builder) rdata(a Record) error {
	switch a.Type {
	case TypeA:
		s, ok := a.Data.(string)
		if !ok {
			return dnsErr("A data must be a string")
		}
		ip, err := ipv4(s)
		if err != nil {
			return err
		}
		b.out = append(b.out, ip...)
	case TypeAAAA:
		s, ok := a.Data.(string)
		if !ok {
			return dnsErr("AAAA data must be a string")
		}
		ip, err := ipv6(s)
		if err != nil {
			return err
		}
		b.out = append(b.out, ip...)
	case TypeCNAME, TypeNS:
		s, ok := a.Data.(string)
		if !ok {
			return dnsErr("name data must be a string")
		}
		return b.name(s)
	case TypeMX:
		mx, ok := a.Data.(MX)
		if !ok {
			return dnsErr("MX data must be an MX")
		}
		b.u16(int(mx.Preference))
		return b.name(mx.Exchange)
	case TypeTXT:
		strs, ok := a.Data.([]string)
		if !ok {
			return dnsErr("TXT data must be a []string")
		}
		for _, s := range strs {
			if len(s) > 255 {
				return dnsErr("TXT string too long")
			}
			b.out = append(b.out, byte(len(s)))
			b.out = append(b.out, s...)
		}
	default:
		raw, ok := a.Data.([]byte)
		if !ok {
			return dnsErr("data for type %d must be []byte", a.Type)
		}
		b.out = append(b.out, raw...)
	}
	return nil
}

type zoneIndex map[string][]ZoneRecord

func newZoneIndex(zone []ZoneRecord) zoneIndex {
	idx := zoneIndex{}
	for _, r := range zone {
		key := strings.ToLower(strings.TrimSuffix(r.Name, "."))
		idx[key] = append(idx[key], r)
	}
	return idx
}

func (idx zoneIndex) resolve(name string, qtype uint16) (exists bool, answers []Record) {
	current := strings.TrimSuffix(name, ".")
	for hop := 0; hop <= maxHops; hop++ {
		records := idx[strings.ToLower(current)]
		if len(records) == 0 {
			break
		}
		exists = true
		label := current
		if hop == 0 {
			label = name
		}
		var direct []Record
		for _, r := range records {
			if qtype == TypeANY || TypeByName[r.Type] == qtype {
				direct = append(direct, Record{label, TypeByName[r.Type], ClassIN, r.TTL, r.Data})
			}
		}
		if len(direct) > 0 {
			answers = append(answers, direct...)
			break
		}
		var cname *ZoneRecord
		for i := range records {
			if records[i].Type == "CNAME" {
				cname = &records[i]
				break
			}
		}
		if cname == nil || qtype == TypeCNAME {
			break
		}
		answers = append(answers, Record{label, TypeCNAME, ClassIN, cname.TTL, cname.Data})
		target, _ := cname.Data.(string)
		current = strings.TrimSuffix(target, ".")
	}
	return exists, answers
}

// handle answers one datagram. A nil result means: drop the packet.
func (idx zoneIndex) handle(packet []byte) []byte {
	q, err := ParseMessage(packet)
	if err != nil {
		if len(packet) < 2 {
			return nil
		}
		out, _ := BuildMessage(Message{ID: binary.BigEndian.Uint16(packet), Flags: Flags{QR: 1, RCode: 1}})
		return out
	}
	if q.Flags.QR == 1 {
		return nil
	}
	flags := Flags{QR: 1, Opcode: q.Flags.Opcode, AA: 1, RD: q.Flags.RD}
	resp := Message{ID: q.ID, Flags: flags}
	switch {
	case len(q.Questions) != 1:
		resp.Flags.AA, resp.Flags.RCode = 0, 1
	case q.Flags.Opcode != 0:
		resp.Flags.AA, resp.Flags.RCode = 0, 4
	case q.Questions[0].Class != ClassIN:
		resp.Flags.AA, resp.Flags.RCode = 0, 5
		resp.Questions = q.Questions
	default:
		exists, answers := idx.resolve(q.Questions[0].Name, q.Questions[0].Type)
		if !exists {
			resp.Flags.RCode = 3
		}
		resp.Questions, resp.Answers = q.Questions, answers
	}
	out, err := BuildMessage(resp)
	if err != nil {
		// Bad zone data: answer SERVFAIL instead of staying silent.
		out, _ = BuildMessage(Message{ID: q.ID, Flags: Flags{QR: 1, Opcode: q.Flags.Opcode, RD: q.Flags.RD, RCode: 2}, Questions: q.Questions})
		return out
	}
	if len(out) > maxUDP {
		resp.Flags.TC, resp.Answers = 1, nil
		out, _ = BuildMessage(resp)
	}
	return out
}

// Serve answers DNS queries arriving on conn from zone until ctx is cancelled
// or conn fails. It closes conn before returning.
func Serve(ctx context.Context, conn net.PacketConn, zone []ZoneRecord) error {
	idx := newZoneIndex(zone)
	done := make(chan struct{})
	defer close(done)
	go func() {
		select {
		case <-ctx.Done():
			conn.Close()
		case <-done:
		}
	}()
	defer conn.Close()
	buf := make([]byte, 65535)
	for {
		n, peer, err := conn.ReadFrom(buf)
		if err != nil {
			if ctx.Err() != nil || errors.Is(err, net.ErrClosed) {
				return nil
			}
			var ne net.Error
			if errors.As(err, &ne) && ne.Timeout() {
				time.Sleep(time.Millisecond)
				continue
			}
			return err
		}
		if reply := idx.handle(buf[:n]); reply != nil {
			_, _ = conn.WriteTo(reply, peer)
		}
	}
}
