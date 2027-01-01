package dnsserver

import (
	"bytes"
	"context"
	"encoding/binary"
	"errors"
	"net"
	"reflect"
	"sort"
	"strings"
	"testing"
	"time"
)

// ---- independent helpers (tests must not depend on the learner's code) ----

func nameBytes(name string) []byte {
	var out []byte
	for _, l := range strings.Split(name, ".") {
		if l == "" {
			continue
		}
		out = append(out, byte(len(l)))
		out = append(out, l...)
	}
	return append(out, 0)
}

type q struct {
	id     uint16
	name   string
	typ    uint16
	class  uint16
	flags  uint16
	extras []string
}

func query(o q) []byte {
	if o.id == 0 {
		o.id = 0x1234
	}
	if o.typ == 0 {
		o.typ = 1
	}
	if o.class == 0 {
		o.class = 1
	}
	if o.flags == 0 {
		o.flags = 0x0100
	}
	h := make([]byte, 12)
	binary.BigEndian.PutUint16(h[0:], o.id)
	binary.BigEndian.PutUint16(h[2:], o.flags)
	binary.BigEndian.PutUint16(h[4:], uint16(1+len(o.extras)))
	question := func(n string, t, c uint16) []byte {
		tail := make([]byte, 4)
		binary.BigEndian.PutUint16(tail[0:], t)
		binary.BigEndian.PutUint16(tail[2:], c)
		return append(nameBytes(n), tail...)
	}
	out := append(h, question(o.name, o.typ, o.class)...)
	for _, e := range o.extras {
		out = append(out, question(e, 1, 1)...)
	}
	return out
}

func mustParse(t *testing.T, b []byte) *Message {
	t.Helper()
	m, err := ParseMessage(b)
	if err != nil {
		t.Fatalf("ParseMessage: %v", err)
	}
	return m
}

func mustBuild(t *testing.T, m Message) []byte {
	t.Helper()
	b, err := BuildMessage(m)
	if err != nil {
		t.Fatalf("BuildMessage: %v", err)
	}
	return b
}

func rec(name string, typ uint16, data any) Record {
	return Record{Name: name, Type: typ, Class: 1, TTL: 1, Data: data}
}

func isDNSError(err error) bool {
	var de *DNSError
	return errors.As(err, &de)
}

var zone = []ZoneRecord{
	{"example.com", "A", 300, "93.184.216.34"},
	{"example.com", "AAAA", 300, "2001:db8::1"},
	{"example.com", "MX", 3600, MX{10, "mail.example.com"}},
	{"example.com", "MX", 3600, MX{20, "backup.example.com"}},
	{"example.com", "TXT", 60, []string{"v=spf1 -all"}},
	{"example.com", "NS", 3600, "ns1.example.com"},
	{"mail.example.com", "A", 300, "192.0.2.25"},
	{"www.example.com", "CNAME", 60, "example.com"},
	{"blog.example.com", "CNAME", 60, "www.example.com"},
	{"ext.example.com", "CNAME", 60, "elsewhere.test"},
}

// ---------------------------------------------------------------- names

func TestEncodeName(t *testing.T) {
	defer guard(t)
	for _, c := range []struct {
		in   string
		want []byte
	}{
		{"www.example.com", nameBytes("www.example.com")},
		{"example.com.", nameBytes("example.com")},
		{"", []byte{0}},
		{".", []byte{0}},
	} {
		got, err := EncodeName(c.in)
		if err != nil || !bytes.Equal(got, c.want) {
			t.Errorf("EncodeName(%q) = %v, %v; want %v", c.in, got, err, c.want)
		}
	}
	got, err := EncodeName("héllo.com")
	if err != nil || !bytes.Equal(got[:7], []byte{6, 0x68, 0xc3, 0xa9, 0x6c, 0x6c, 0x6f}) {
		t.Errorf("EncodeName(héllo.com) = %v, %v", got, err)
	}
}

func TestEncodeNameRejectsInvalidNames(t *testing.T) {
	defer guard(t)
	for _, bad := range []string{"a..b", strings.Repeat("a", 64) + ".com", strings.Repeat("abcd.", 59) + "abcd", ".leading"} {
		if _, err := EncodeName(bad); !isDNSError(err) {
			t.Errorf("EncodeName(%.20q) error = %v, want *DNSError", bad, err)
		}
	}
	if _, err := EncodeName(strings.Repeat("a", 63) + ".com"); err != nil {
		t.Errorf("63-byte label: %v", err)
	}
}

func TestDecodeNamePlainPointerChainNextOffset(t *testing.T) {
	defer guard(t)
	buf := append(make([]byte, 12), nameBytes("example.com")...)
	buf = append(buf, 3, 0x77, 0x77, 0x77, 0xc0, 12)
	buf = append(buf, 0xc0, 12+13)
	for _, c := range []struct {
		offset int
		name   string
		next   int
	}{
		{12, "example.com", 12 + 13},
		{12 + 13, "www.example.com", 12 + 13 + 6},
		{12 + 13 + 6, "www.example.com", 12 + 13 + 8},
	} {
		name, next, err := DecodeName(buf, c.offset)
		if err != nil || name != c.name || next != c.next {
			t.Errorf("DecodeName(%d) = %q, %d, %v; want %q, %d", c.offset, name, next, err, c.name, c.next)
		}
	}
	if name, next, err := DecodeName([]byte{0}, 0); err != nil || name != "" || next != 1 {
		t.Errorf("root = %q, %d, %v", name, next, err)
	}
}

func TestDecodeNameHostileInputReturnsDNSError(t *testing.T) {
	defer guard(t)
	cases := map[string][]byte{
		"self pointer":           {0xc0, 0x00},
		"pointer cycle":          {0xc0, 0x02, 0xc0, 0x00},
		"pointer out of range":   {0xc0, 0x40},
		"label runs off the end": {5, 0x61, 0x62},
		"no terminator":          {1, 0x61},
		"truncated pointer":      {0xc0},
		"reserved label type 01": {0x40, 0x61, 0},
		"reserved label type 10": {0x80, 0x61, 0},
		"empty buffer":           {},
	}
	for label, buf := range cases {
		if _, _, err := DecodeName(buf, 0); !isDNSError(err) {
			t.Errorf("%s: error = %v, want *DNSError", label, err)
		}
	}
}

// ---------------------------------------------------------------- messages

func TestParseAQuery(t *testing.T) {
	defer guard(t)
	m := mustParse(t, query(q{id: 0xbeef, name: "www.example.com", typ: 28}))
	if m.ID != 0xbeef {
		t.Errorf("id = %#x", m.ID)
	}
	if want := (Flags{RD: 1}); m.Flags != want {
		t.Errorf("flags = %+v, want %+v", m.Flags, want)
	}
	if want := []Question{{"www.example.com", 28, 1}}; !reflect.DeepEqual(m.Questions, want) {
		t.Errorf("questions = %+v", m.Questions)
	}
	if len(m.Answers) != 0 {
		t.Errorf("answers = %+v", m.Answers)
	}
}

func TestParseFlagBits(t *testing.T) {
	defer guard(t)
	m := mustParse(t, query(q{name: "a.b", flags: 0b1_0010_1_1_1_1_000_0011}))
	if want := (Flags{QR: 1, Opcode: 2, AA: 1, TC: 1, RD: 1, RA: 1, RCode: 3}); m.Flags != want {
		t.Errorf("flags = %+v, want %+v", m.Flags, want)
	}
}

func TestBuildThenParseRoundTripsEveryRecordType(t *testing.T) {
	defer guard(t)
	answers := []Record{
		{"example.com", TypeA, 1, 300, "93.184.216.34"},
		{"example.com", TypeAAAA, 1, 300, "2001:db8::1"},
		{"www.example.com", TypeCNAME, 1, 60, "example.com"},
		{"example.com", TypeMX, 1, 3600, MX{10, "mail.example.com"}},
		{"example.com", TypeNS, 1, 3600, "ns1.example.com"},
		{"example.com", TypeTXT, 1, 5, []string{"v=spf1 -all", "second string"}},
	}
	b := mustBuild(t, Message{ID: 7, Flags: Flags{QR: 1, AA: 1, RD: 1}, Questions: []Question{{"example.com", 1, 1}}, Answers: answers})
	m := mustParse(t, b)
	if m.ID != 7 {
		t.Errorf("id = %d", m.ID)
	}
	if want := (Flags{QR: 1, AA: 1, RD: 1}); m.Flags != want {
		t.Errorf("flags = %+v", m.Flags)
	}
	want := answers
	want[1].Data = "2001:db8:0:0:0:0:0:1"
	if !reflect.DeepEqual(m.Answers, want) {
		t.Errorf("answers = %+v\nwant     %+v", m.Answers, want)
	}
}

func TestBuildUnknownTypeIsOpaqueBytes(t *testing.T) {
	defer guard(t)
	b := mustBuild(t, Message{ID: 1, Answers: []Record{rec("a.test", 99, []byte{1, 2, 3})}})
	if got := mustParse(t, b).Answers[0].Data; !reflect.DeepEqual(got, []byte{1, 2, 3}) {
		t.Errorf("data = %v", got)
	}
}

func TestBuildRejectsBadRecordData(t *testing.T) {
	defer guard(t)
	for _, r := range []Record{
		rec("a.test", TypeA, "1.2.3"),
		rec("a.test", TypeA, "1.2.3.256"),
		rec("a.test", TypeAAAA, "not-an-address"),
		rec("a.test", TypeAAAA, "1.2.3.4"),
		rec("a.test", TypeTXT, []string{strings.Repeat("x", 256)}),
		rec("a..test", TypeA, "1.2.3.4"),
	} {
		if _, err := BuildMessage(Message{ID: 1, Answers: []Record{r}}); !isDNSError(err) {
			t.Errorf("%+v: error = %v, want *DNSError", r, err)
		}
	}
}

func TestBuildCompressesRepeatedNames(t *testing.T) {
	defer guard(t)
	b := mustBuild(t, Message{
		ID: 1, Flags: Flags{QR: 1},
		Questions: []Question{{"www.example.com", 1, 1}},
		Answers:   []Record{rec("www.example.com", 1, "1.2.3.4")},
	})
	// header 12 + question (17 + 4) + answer (2-byte pointer + 10 + 4)
	if len(b) != 12+17+4+2+10+4 {
		t.Fatalf("length = %d", len(b))
	}
	if b[33] != 0xc0 || b[34] != 0x0c {
		t.Errorf("pointer bytes = % x", b[33:35])
	}
}

func TestBuildCompressesSharedSuffixesAndNamesInsideRData(t *testing.T) {
	defer guard(t)
	plain := len(nameBytes("mail.example.com")) + len(nameBytes("example.com"))
	b := mustBuild(t, Message{ID: 1, Answers: []Record{rec("example.com", TypeMX, MX{5, "mail.example.com"})}})
	if len(b) >= 12+plain+10+2 {
		t.Errorf("length %d: the exchange name should end in a pointer to example.com", len(b))
	}
	if got := mustParse(t, b).Answers[0].Data; got != (MX{5, "mail.example.com"}) {
		t.Errorf("data = %+v", got)
	}
}

func TestBuildCompressionIsCaseInsensitiveButPreservesFirstSpelling(t *testing.T) {
	defer guard(t)
	b := mustBuild(t, Message{ID: 1, Answers: []Record{rec("Example.COM", 1, "1.1.1.1"), rec("example.com", 1, "2.2.2.2")}})
	m := mustParse(t, b)
	if m.Answers[0].Name != "Example.COM" || m.Answers[1].Name != "Example.COM" {
		t.Errorf("names = %q, %q", m.Answers[0].Name, m.Answers[1].Name)
	}
}

func TestParseHandlesCompressedNamesFromAnotherEncoder(t *testing.T) {
	defer guard(t)
	header := []byte{0, 9, 0x81, 0x80, 0, 1, 0, 1, 0, 0, 0, 0}
	question := append(nameBytes("example.com"), 0, 1, 0, 1)
	answer := []byte{0xc0, 12, 0, 1, 0, 1, 0, 0, 0x0e, 0x10, 0, 4, 10, 0, 0, 7}
	m := mustParse(t, bytes.Join([][]byte{header, question, answer}, nil))
	want := []Record{{"example.com", 1, 1, 3600, "10.0.0.7"}}
	if !reflect.DeepEqual(m.Answers, want) {
		t.Errorf("answers = %+v", m.Answers)
	}
}

func TestParseReturnsDNSErrorOnTruncatedOrInconsistentPackets(t *testing.T) {
	defer guard(t)
	good := mustBuild(t, Message{ID: 1, Questions: []Question{{"example.com", 1, 1}}, Answers: []Record{rec("example.com", 1, "1.2.3.4")}})
	for cut := 0; cut < len(good); cut++ {
		if _, err := ParseMessage(good[:cut]); !isDNSError(err) {
			t.Errorf("cut at %d: error = %v, want *DNSError", cut, err)
		}
	}
	lying := append([]byte(nil), good...)
	binary.BigEndian.PutUint16(lying[6:], 50) // claims 50 answers
	if _, err := ParseMessage(lying); !isDNSError(err) {
		t.Errorf("lying count: %v", err)
	}
	badRdLen := append([]byte(nil), good...)
	binary.BigEndian.PutUint16(badRdLen[len(badRdLen)-6:], 200)
	if _, err := ParseMessage(badRdLen); !isDNSError(err) {
		t.Errorf("bad rdlength: %v", err)
	}
}

// ---------------------------------------------------------------- server

// startServer runs Serve on 127.0.0.1:0 and returns the address. A panic in
// Serve (the starter) is reported through the returned check function.
func startServer(t *testing.T, zone []ZoneRecord) (addr string, crashed <-chan any) {
	t.Helper()
	conn, err := net.ListenPacket("udp4", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	crash := make(chan any, 1)
	go func() {
		defer close(done)
		defer func() {
			if r := recover(); r != nil {
				crash <- r
			}
		}()
		_ = Serve(ctx, conn, zone)
	}()
	t.Cleanup(func() {
		cancel()
		conn.Close()
		select {
		case <-done:
		case <-time.After(2 * time.Second):
			t.Error("Serve did not return after the context was cancelled")
		}
	})
	return conn.LocalAddr().String(), crash
}

type harness struct {
	t       *testing.T
	addr    string
	crashed <-chan any
}

func newHarness(t *testing.T, zone []ZoneRecord) *harness {
	addr, crashed := startServer(t, zone)
	return &harness{t, addr, crashed}
}

func (h *harness) dial() *net.UDPConn {
	h.t.Helper()
	raddr, _ := net.ResolveUDPAddr("udp4", h.addr)
	c, err := net.DialUDP("udp4", nil, raddr)
	if err != nil {
		h.t.Fatal(err)
	}
	h.t.Cleanup(func() { c.Close() })
	return c
}

// read waits up to total for one datagram, polling so that a crashed server fails fast.
func (h *harness) read(c *net.UDPConn, total time.Duration) ([]byte, bool) {
	h.t.Helper()
	buf := make([]byte, 65535)
	deadline := time.Now().Add(total)
	for time.Now().Before(deadline) {
		select {
		case r := <-h.crashed:
			h.t.Fatalf("Serve panicked: %v", r)
		default:
		}
		_ = c.SetReadDeadline(time.Now().Add(20 * time.Millisecond))
		n, err := c.Read(buf)
		if err == nil {
			return buf[:n], true
		}
		var ne net.Error
		if !errors.As(err, &ne) || !ne.Timeout() {
			h.t.Fatalf("read: %v", err)
		}
	}
	return nil, false
}

func (h *harness) askRaw(packet []byte) []byte {
	h.t.Helper()
	c := h.dial()
	if _, err := c.Write(packet); err != nil {
		h.t.Fatal(err)
	}
	b, ok := h.read(c, 1500*time.Millisecond)
	if !ok {
		h.t.Fatal("no reply")
	}
	return b
}

func (h *harness) ask(packet []byte) *Message { return mustParse(h.t, h.askRaw(packet)) }

func (h *harness) expectSilence(packet []byte) {
	h.t.Helper()
	c := h.dial()
	if _, err := c.Write(packet); err != nil {
		h.t.Fatal(err)
	}
	if b, ok := h.read(c, 250*time.Millisecond); ok {
		h.t.Fatalf("unexpected reply % x", b)
	}
}

type row struct {
	Name string
	Type uint16
	Data any
}

func rows(as []Record) []row {
	var out []row
	for _, a := range as {
		out = append(out, row{a.Name, a.Type, a.Data})
	}
	return out
}

func TestServerAnswersAQueriesAuthoritatively(t *testing.T) {
	defer guard(t)
	h := newHarness(t, zone)
	m := h.ask(query(q{id: 0xabcd, name: "example.com", typ: 1}))
	if m.ID != 0xabcd {
		t.Errorf("id = %#x", m.ID)
	}
	if want := (Flags{QR: 1, AA: 1, RD: 1}); m.Flags != want {
		t.Errorf("flags = %+v, want %+v", m.Flags, want)
	}
	if want := []Question{{"example.com", 1, 1}}; !reflect.DeepEqual(m.Questions, want) {
		t.Errorf("questions = %+v", m.Questions)
	}
	if want := []Record{{"example.com", 1, 1, 300, "93.184.216.34"}}; !reflect.DeepEqual(m.Answers, want) {
		t.Errorf("answers = %+v", m.Answers)
	}
}

func TestServerNamesMatchCaseInsensitivelyAndAskedSpellingIsEchoed(t *testing.T) {
	defer guard(t)
	h := newHarness(t, zone)
	m := h.ask(query(q{name: "ExAmPlE.CoM", typ: 1}))
	if len(m.Answers) != 1 || m.Answers[0].Name != "ExAmPlE.CoM" {
		t.Errorf("answers = %+v", m.Answers)
	}
}

func TestServerMultipleRecordsMXTXTAAAA(t *testing.T) {
	defer guard(t)
	h := newHarness(t, zone)
	mx := h.ask(query(q{name: "example.com", typ: 15}))
	want := []row{{"example.com", 15, MX{10, "mail.example.com"}}, {"example.com", 15, MX{20, "backup.example.com"}}}
	if got := rows(mx.Answers); !reflect.DeepEqual(got, want) {
		t.Errorf("MX = %+v", got)
	}
	txt := h.ask(query(q{name: "example.com", typ: 16}))
	if !reflect.DeepEqual(txt.Answers[0].Data, []string{"v=spf1 -all"}) {
		t.Errorf("TXT = %+v", txt.Answers)
	}
	aaaa := h.ask(query(q{name: "example.com", typ: 28}))
	if aaaa.Answers[0].Data != "2001:db8:0:0:0:0:0:1" {
		t.Errorf("AAAA = %+v", aaaa.Answers)
	}
}

func TestServerNXDomainAndNoData(t *testing.T) {
	defer guard(t)
	h := newHarness(t, zone)
	nx := h.ask(query(q{name: "nope.example.com", typ: 1}))
	if nx.Flags.RCode != 3 || nx.Flags.AA != 1 || len(nx.Answers) != 0 {
		t.Errorf("nxdomain = %+v %+v", nx.Flags, nx.Answers)
	}
	nodata := h.ask(query(q{name: "mail.example.com", typ: 28}))
	if nodata.Flags.RCode != 0 || len(nodata.Answers) != 0 {
		t.Errorf("nodata = %+v %+v", nodata.Flags, nodata.Answers)
	}
}

func TestServerCNAMEChainsAreFollowedInsideTheZone(t *testing.T) {
	defer guard(t)
	h := newHarness(t, zone)
	www := h.ask(query(q{name: "www.example.com", typ: 1}))
	want := []row{{"www.example.com", 5, "example.com"}, {"example.com", 1, "93.184.216.34"}}
	if got := rows(www.Answers); !reflect.DeepEqual(got, want) {
		t.Errorf("www = %+v", got)
	}
	blog := h.ask(query(q{name: "blog.example.com", typ: 1}))
	var types []uint16
	for _, a := range blog.Answers {
		types = append(types, a.Type)
	}
	if !reflect.DeepEqual(types, []uint16{5, 5, 1}) {
		t.Errorf("blog types = %v", types)
	}
	ext := h.ask(query(q{name: "ext.example.com", typ: 1}))
	if got := rows(ext.Answers); len(got) != 1 || got[0].Type != 5 || got[0].Data != "elsewhere.test" {
		t.Errorf("ext = %+v", got)
	}
	asCNAME := h.ask(query(q{name: "www.example.com", typ: 5}))
	if len(asCNAME.Answers) != 1 || asCNAME.Answers[0].Type != 5 {
		t.Errorf("as CNAME = %+v", asCNAME.Answers)
	}
}

func TestServerCNAMELoopTerminates(t *testing.T) {
	defer guard(t)
	h := newHarness(t, []ZoneRecord{{"a.test", "CNAME", 1, "b.test"}, {"b.test", "CNAME", 1, "a.test"}})
	m := h.ask(query(q{name: "a.test", typ: 1}))
	if len(m.Answers) > 9 || m.Flags.RCode != 0 {
		t.Errorf("answers = %d, rcode = %d", len(m.Answers), m.Flags.RCode)
	}
}

func TestServerANYReturnsEveryRecordAtTheName(t *testing.T) {
	defer guard(t)
	h := newHarness(t, zone)
	if m := h.ask(query(q{name: "example.com", typ: 255})); len(m.Answers) != 6 {
		t.Errorf("answers = %d, want 6", len(m.Answers))
	}
}

func TestServerRejectsUnsupportedOpcodesAndClasses(t *testing.T) {
	defer guard(t)
	h := newHarness(t, zone)
	if m := h.ask(query(q{name: "example.com", flags: 0x2800 | 0x0100})); m.Flags.RCode != 4 {
		t.Errorf("opcode 5: rcode = %d, want 4", m.Flags.RCode)
	}
	if m := h.ask(query(q{name: "example.com", class: 3})); m.Flags.RCode != 5 {
		t.Errorf("class 3: rcode = %d, want 5", m.Flags.RCode)
	}
}

func TestServerMalformedPacketsGetFORMERRTinyOnesAreDropped(t *testing.T) {
	defer guard(t)
	h := newHarness(t, zone)
	m := h.ask(query(q{id: 0x4242, name: "example.com"})[:20])
	if m.ID != 0x4242 || m.Flags.QR != 1 || m.Flags.RCode != 1 {
		t.Errorf("truncated: id = %#x flags = %+v", m.ID, m.Flags)
	}
	h.expectSilence([]byte{1})
	two := h.ask(query(q{id: 5, name: "example.com", extras: []string{"example.org"}}))
	if two.Flags.RCode != 1 {
		t.Errorf("two questions: rcode = %d", two.Flags.RCode)
	}
}

func TestServerIgnoresResponses(t *testing.T) {
	defer guard(t)
	h := newHarness(t, zone)
	h.expectSilence(query(q{name: "example.com", flags: 0x8180}))
}

func TestServerOversizedAnswersAreTruncatedWithTCSet(t *testing.T) {
	defer guard(t)
	var records []ZoneRecord
	for i := 0; i < 60; i++ {
		records = append(records, ZoneRecord{"big.test", "A", 1, net.IPv4(10, 0, 0, byte(i)).String()})
	}
	h := newHarness(t, records)
	raw := h.askRaw(query(q{name: "big.test", typ: 1}))
	if len(raw) > 512 {
		t.Errorf("reply is %d bytes", len(raw))
	}
	m := mustParse(t, raw)
	if m.Flags.TC != 1 || len(m.Answers) != 0 || len(m.Questions) != 1 {
		t.Errorf("flags = %+v, answers = %d, questions = %d", m.Flags, len(m.Answers), len(m.Questions))
	}
}

func TestServerSurvivesGarbageAndKeepsAnswering(t *testing.T) {
	defer guard(t)
	h := newHarness(t, zone)
	for _, junk := range [][]byte{{}, bytes.Repeat([]byte{0xff}, 40), bytes.Repeat([]byte{0xc0, 0x0c}, 30)} {
		c := h.dial()
		_, _ = c.Write(junk)
	}
	if m := h.ask(query(q{name: "example.com"})); len(m.Answers) != 1 {
		t.Errorf("answers = %+v", m.Answers)
	}
}

func TestServerStopsWhenContextIsCancelled(t *testing.T) {
	defer guard(t)
	conn, err := net.ListenPacket("udp4", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	result := make(chan any, 1)
	go func() {
		defer func() { result <- recover() }()
		_ = Serve(ctx, conn, zone)
	}()
	t.Cleanup(func() { cancel(); conn.Close() })
	time.Sleep(20 * time.Millisecond)
	cancel()
	select {
	case r := <-result:
		if r != nil {
			t.Fatalf("Serve panicked: %v", r)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("Serve did not return after cancel")
	}
}

// A real resolver: Go's own pure-Go DNS client, pointed at the test server.
func TestServerRealResolverUnderstandsTheAnswers(t *testing.T) {
	defer guard(t)
	h := newHarness(t, zone)
	// Fail fast if Serve panics instead of waiting for resolver timeouts.
	select {
	case r := <-h.crashed:
		t.Fatalf("Serve panicked: %v", r)
	case <-time.After(20 * time.Millisecond):
	}
	r := &net.Resolver{
		PreferGo: true,
		Dial: func(ctx context.Context, network, _ string) (net.Conn, error) {
			var d net.Dialer
			return d.DialContext(ctx, network, h.addr)
		},
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	v4, err := r.LookupIP(ctx, "ip4", "example.com.")
	if err != nil || len(v4) != 1 || v4[0].String() != "93.184.216.34" {
		t.Errorf("ip4 = %v, %v", v4, err)
	}
	v6, err := r.LookupIP(ctx, "ip6", "example.com.")
	if err != nil || len(v6) != 1 || v6[0].String() != "2001:db8::1" {
		t.Errorf("ip6 = %v, %v", v6, err)
	}
	mx, err := r.LookupMX(ctx, "example.com.")
	if err != nil {
		t.Fatalf("MX: %v", err)
	}
	sort.Slice(mx, func(i, j int) bool { return mx[i].Pref < mx[j].Pref })
	if len(mx) != 2 || mx[0].Host != "mail.example.com." || mx[0].Pref != 10 || mx[1].Host != "backup.example.com." || mx[1].Pref != 20 {
		t.Errorf("MX = %+v", mx)
	}
	txt, err := r.LookupTXT(ctx, "example.com.")
	if err != nil || !reflect.DeepEqual(txt, []string{"v=spf1 -all"}) {
		t.Errorf("TXT = %v, %v", txt, err)
	}
	cname, err := r.LookupCNAME(ctx, "www.example.com.")
	if err != nil || cname != "example.com." {
		t.Errorf("CNAME = %q, %v", cname, err)
	}
	ns, err := r.LookupNS(ctx, "example.com.")
	if err != nil || len(ns) != 1 || ns[0].Host != "ns1.example.com." {
		t.Errorf("NS = %+v, %v", ns, err)
	}
	_, err = r.LookupIP(ctx, "ip4", "nope.example.com.")
	var dnsErr *net.DNSError
	if !errors.As(err, &dnsErr) || !dnsErr.IsNotFound {
		t.Errorf("nope.example.com: error = %v, want a not-found *net.DNSError", err)
	}
}
