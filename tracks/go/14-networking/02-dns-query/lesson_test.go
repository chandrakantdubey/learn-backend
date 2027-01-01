package lesson

import (
	"bytes"
	"encoding/binary"
	"errors"
	"net"
	"reflect"
	"strings"
	"sync"
	"testing"
	"time"
)

// ---- helpers to hand-build wire messages ----

func u16(n int) []byte { return []byte{byte(n >> 8), byte(n)} }
func u32(n uint32) []byte {
	return []byte{byte(n >> 24), byte(n >> 16), byte(n >> 8), byte(n)}
}
func cat(parts ...[]byte) []byte { return bytes.Join(parts, nil) }

func name(s string) []byte {
	var out []byte
	for _, l := range strings.Split(s, ".") {
		if l != "" {
			out = append(out, byte(len(l)))
			out = append(out, l...)
		}
	}
	return append(out, 0)
}
func ptr(offset int) []byte { return u16(0xc000 | offset) }
func question(n []byte, qtype int) []byte {
	return cat(n, u16(qtype), u16(1))
}
func record(n []byte, rtype int, ttl uint32, rdata []byte) []byte {
	return cat(n, u16(rtype), u16(1), u32(ttl), u16(len(rdata)), rdata)
}
func message(id, flags int, qd, an [][]byte) []byte {
	return cat(u16(id), u16(flags), u16(len(qd)), u16(len(an)), u16(0), u16(0), cat(qd...), cat(an...))
}

func mustDecode(t *testing.T, b []byte) *Response {
	t.Helper()
	r, err := DecodeResponse(b)
	if err != nil {
		t.Fatalf("DecodeResponse: %v", err)
	}
	return r
}

func mustFail(t *testing.T, b []byte, why string) {
	t.Helper()
	_, err := DecodeResponse(b)
	if !errors.Is(err, ErrMalformed) {
		t.Fatalf("%s: want ErrMalformed, got %v", why, err)
	}
}

// ---- EncodeName ----

func TestEncodeName(t *testing.T) {
	got, err := EncodeName("example.com")
	if err != nil || !bytes.Equal(got, []byte("\x07example\x03com\x00")) {
		t.Fatalf("got %q, %v", got, err)
	}
	for _, in := range []string{"", "."} {
		got, err := EncodeName(in)
		if err != nil || !bytes.Equal(got, []byte{0}) {
			t.Fatalf("root %q: got %v, %v", in, got, err)
		}
	}
	a, _ := EncodeName("a.b.")
	b, _ := EncodeName("a.b")
	if !bytes.Equal(a, b) {
		t.Fatal("trailing dot must be ignored")
	}
}

func TestEncodeNameRejects(t *testing.T) {
	for _, bad := range []string{"a..b", ".a", strings.Repeat("x", 64) + ".com", strings.TrimSuffix(strings.Repeat("ab.", 130), "."), "bücher.de"} {
		if _, err := EncodeName(bad); err == nil {
			t.Errorf("%q should be rejected", bad)
		}
	}
	if _, err := EncodeName(strings.Repeat("x", 63) + ".com"); err != nil {
		t.Errorf("63-byte label: %v", err)
	}
}

func TestEncodeNameExactly255(t *testing.T) {
	n := strings.Join([]string{strings.Repeat("a", 63), strings.Repeat("a", 63), strings.Repeat("a", 63), strings.Repeat("a", 61)}, ".")
	got, err := EncodeName(n)
	if err != nil || len(got) != 255 {
		t.Fatalf("len %d, err %v", len(got), err)
	}
	if _, err := EncodeName(n + "b"); err == nil {
		t.Fatal("256 bytes must be rejected")
	}
}

// ---- BuildQuery ----

func TestBuildQueryExactBytes(t *testing.T) {
	q, err := BuildQuery(0xabcd, "example.com", TypeA, true)
	if err != nil {
		t.Fatal(err)
	}
	want := cat(u16(0xabcd), u16(0x0100), u16(1), u16(0), u16(0), u16(0), name("example.com"), u16(1), u16(1))
	if !bytes.Equal(q, want) {
		t.Fatalf("got % x\nwant % x", q, want)
	}
}

func TestBuildQueryTypeAndRD(t *testing.T) {
	q, _ := BuildQuery(1, "a.io", TypeAAAA, false)
	if binary.BigEndian.Uint16(q[2:]) != 0 {
		t.Error("RD must be clear")
	}
	if binary.BigEndian.Uint16(q[len(q)-4:]) != 28 || binary.BigEndian.Uint16(q[len(q)-2:]) != 1 {
		t.Error("type/class wrong")
	}
	q, _ = BuildQuery(1, "a.io", TypeCNAME, true)
	if binary.BigEndian.Uint16(q[len(q)-4:]) != 5 {
		t.Error("CNAME type wrong")
	}
	q, _ = BuildQuery(65535, "a.io", TypeA, true)
	if q[0] != 0xff || q[1] != 0xff {
		t.Error("id 65535")
	}
}

func TestBuildQueryValidates(t *testing.T) {
	if _, err := BuildQuery(1, "a.io", 15, true); err == nil {
		t.Error("unsupported type must fail")
	}
	if _, err := BuildQuery(1, "a..io", TypeA, true); err == nil {
		t.Error("bad name must fail")
	}
}

func TestQueryDecodesAsQuestion(t *testing.T) {
	q, _ := BuildQuery(7, "Example.COM", TypeAAAA, true)
	r := mustDecode(t, q)
	if r.ID != 7 || r.QR || !r.RD || len(r.Answers) != 0 {
		t.Fatalf("%+v", r)
	}
	if !reflect.DeepEqual(r.Questions, []Question{{"Example.COM", TypeAAAA}}) {
		t.Fatalf("%+v", r.Questions)
	}
}

// ---- DecodeResponse ----

func TestDecodeHeaderFlags(t *testing.T) {
	flags := 0x8000 | 2<<11 | 0x0400 | 0x0200 | 0x0100 | 0x0080 | 3
	r := mustDecode(t, message(0xbeef, flags, nil, nil))
	if r.ID != 0xbeef || !r.QR || r.Opcode != 2 || !r.AA || !r.TC || !r.RD || !r.RA || r.RCode != 3 {
		t.Fatalf("%+v", r)
	}
	p := mustDecode(t, message(1, 0x8000, nil, nil))
	if p.AA || p.TC || p.RD || p.RA || p.RCode != 0 || p.Opcode != 0 {
		t.Fatalf("%+v", p)
	}
}

func TestDecodeAWithPointerToQuestion(t *testing.T) {
	r := mustDecode(t, message(0x1234, 0x8180,
		[][]byte{question(name("example.com"), 1)},
		[][]byte{record(ptr(12), 1, 300, []byte{93, 184, 216, 34})}))
	if !reflect.DeepEqual(r.Questions, []Question{{"example.com", TypeA}}) {
		t.Fatalf("%+v", r.Questions)
	}
	if !reflect.DeepEqual(r.Answers, []Record{{"example.com", TypeA, 300, "93.184.216.34"}}) {
		t.Fatalf("%+v", r.Answers)
	}
}

func TestDecodeAAAAFormat(t *testing.T) {
	addr := []byte{0x20, 0x01, 0x0d, 0xb8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1}
	r := mustDecode(t, message(1, 0x8180, [][]byte{question(name("v6.test"), 28)}, [][]byte{record(ptr(12), 28, 60, addr)}))
	if r.Answers[0].Type != TypeAAAA || r.Answers[0].Data != "2001:0db8:0000:0000:0000:0000:0000:0001" {
		t.Fatalf("%+v", r.Answers[0])
	}
	ff := mustDecode(t, message(1, 0x8180, nil, [][]byte{record(name("x"), 28, 1, bytes.Repeat([]byte{0xab}, 16))}))
	if ff.Answers[0].Data != strings.Repeat("abab:", 7)+"abab" {
		t.Fatalf("%q", ff.Answers[0].Data)
	}
}

func TestDecodeCNAMEWithSuffixPointer(t *testing.T) {
	q := question(name("www.example.com"), 1) // www at 12, example.com at 16
	target := cat([]byte{3}, []byte("web"), ptr(16))
	a := record(cat([]byte{3}, []byte("web"), ptr(16)), 1, 30, []byte{10, 0, 0, 1})
	r := mustDecode(t, message(1, 0x8180, [][]byte{q}, [][]byte{record(ptr(12), 5, 120, target), a}))
	want := []Record{
		{"www.example.com", TypeCNAME, 120, "web.example.com"},
		{"web.example.com", TypeA, 30, "10.0.0.1"},
	}
	if !reflect.DeepEqual(r.Answers, want) {
		t.Fatalf("%+v", r.Answers)
	}
}

func TestDecodePointerToPointer(t *testing.T) {
	q := question(name("a.example.com"), 1)
	first := record(ptr(12), 1, 1, []byte{1, 1, 1, 1})
	second := record(ptr(12+len(q)), 1, 2, []byte{2, 2, 2, 2})
	r := mustDecode(t, message(1, 0x8180, [][]byte{q}, [][]byte{first, second}))
	if r.Answers[0].Name != "a.example.com" || r.Answers[1].Name != "a.example.com" || r.Answers[1].Data != "2.2.2.2" {
		t.Fatalf("%+v", r.Answers)
	}
}

func TestDecodeUnknownTypeAndLargeTTL(t *testing.T) {
	r := mustDecode(t, message(1, 0x8180, nil, [][]byte{record(name("t.io"), 16, 0xfffffffe, []byte{3, 'a', 'b', 'c'})}))
	if !reflect.DeepEqual(r.Answers, []Record{{"t.io", 16, 4294967294, "03616263"}}) {
		t.Fatalf("%+v", r.Answers)
	}
}

func TestDecodeNXDOMAIN(t *testing.T) {
	r := mustDecode(t, message(1, 0x8183, [][]byte{question(name("nope.test"), 1)}, nil))
	if r.RCode != 3 || len(r.Answers) != 0 {
		t.Fatalf("%+v", r)
	}
}

func TestDecodeEveryTruncatedPrefixIsRejected(t *testing.T) {
	full := message(1, 0x8180,
		[][]byte{question(name("example.com"), 1)},
		[][]byte{record(ptr(12), 1, 300, []byte{1, 2, 3, 4}), record(ptr(12), 28, 5, bytes.Repeat([]byte{1}, 16))})
	mustDecode(t, full)
	for n := 0; n < len(full); n++ {
		mustFail(t, full[:n], "prefix")
	}
}

func TestDecodeLoopsAndForwardPointers(t *testing.T) {
	mustFail(t, message(1, 0x8180, nil, [][]byte{record(ptr(12), 1, 1, []byte{1, 1, 1, 1})}), "self pointer")
	loop := cat(u16(1), u16(0x8180), u16(1), u16(0), u16(0), u16(0), ptr(14), ptr(12), u16(1), u16(1))
	mustFail(t, loop, "two-pointer loop")
	mustFail(t, message(1, 0x8180, [][]byte{question(name("a.b"), 1)}, [][]byte{record(ptr(0x3fff), 1, 1, []byte{1, 1, 1, 1})}), "forward pointer")
}

func TestDecodeBadLengthsAndReservedLabels(t *testing.T) {
	mustFail(t, message(1, 0x8180, nil, [][]byte{record(name("a.b"), 1, 1, []byte{1, 2, 3})}), "short A")
	mustFail(t, message(1, 0x8180, nil, [][]byte{record(name("a.b"), 28, 1, make([]byte, 4))}), "short AAAA")
	mustFail(t, message(1, 0x8180, [][]byte{cat([]byte{0x80, 1, 0}, u16(1), u16(1))}, nil), "reserved label")
}

func TestDecodeRdlengthPastEndAndCountTooLarge(t *testing.T) {
	rr := record(name("a.b"), 1, 1, []byte{1, 2, 3, 4})
	binary.BigEndian.PutUint16(rr[len(rr)-6:], 200)
	mustFail(t, message(1, 0x8180, nil, [][]byte{rr}), "rdlength")
	buf := message(1, 0x8180, nil, [][]byte{record(name("a.b"), 1, 1, []byte{1, 2, 3, 4})})
	binary.BigEndian.PutUint16(buf[6:], 2)
	mustFail(t, buf, "ancount")
}

// ---- AddressesFor ----

func TestAddressesForFollowsChain(t *testing.T) {
	res := &Response{Answers: []Record{
		{"www.example.com", TypeCNAME, 1, "edge.cdn.net"},
		{"edge.cdn.net", TypeCNAME, 1, "Node7.CDN.net"},
		{"node7.cdn.net", TypeA, 1, "10.0.0.7"},
		{"node7.cdn.net", TypeA, 1, "10.0.0.8"},
		{"node7.cdn.net", TypeAAAA, 1, "::1"},
		{"other.net", TypeA, 1, "9.9.9.9"},
	}}
	if got := AddressesFor(res, "WWW.example.com.", TypeA); !reflect.DeepEqual(got, []string{"10.0.0.7", "10.0.0.8"}) {
		t.Fatalf("%v", got)
	}
	if got := AddressesFor(res, "www.example.com", TypeAAAA); !reflect.DeepEqual(got, []string{"::1"}) {
		t.Fatalf("%v", got)
	}
	if got := AddressesFor(res, "missing.test", TypeA); len(got) != 0 {
		t.Fatalf("%v", got)
	}
}

func TestAddressesForTerminatesOnLoop(t *testing.T) {
	res := &Response{Answers: []Record{
		{"a.test", TypeCNAME, 1, "b.test"},
		{"b.test", TypeCNAME, 1, "a.test"},
	}}
	done := make(chan []string, 1)
	go func() { done <- AddressesFor(res, "a.test", TypeA) }()
	select {
	case got := <-done:
		if len(got) != 0 {
			t.Fatalf("%v", got)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("CNAME loop did not terminate")
	}
}

// ---- Resolve against a fake UDP server ----

type fakeServer struct {
	conn *net.UDPConn
	addr string
	mu   sync.Mutex
	seen [][]byte
	done chan struct{}
}

func (f *fakeServer) queries() [][]byte {
	f.mu.Lock()
	defer f.mu.Unlock()
	return append([][]byte(nil), f.seen...)
}

func startServer(t *testing.T, handler func(q []byte, send func([]byte), from *net.UDPAddr)) *fakeServer {
	t.Helper()
	conn, err := net.ListenUDP("udp", &net.UDPAddr{IP: net.IPv4(127, 0, 0, 1)})
	if err != nil {
		t.Fatal(err)
	}
	f := &fakeServer{conn: conn, addr: conn.LocalAddr().String(), done: make(chan struct{})}
	go func() {
		defer close(f.done)
		buf := make([]byte, 4096)
		for {
			n, from, err := conn.ReadFromUDP(buf)
			if err != nil {
				return
			}
			q := append([]byte(nil), buf[:n]...)
			f.mu.Lock()
			f.seen = append(f.seen, q)
			f.mu.Unlock()
			handler(q, func(b []byte) { conn.WriteToUDP(b, from) }, from)
		}
	}()
	t.Cleanup(func() {
		conn.Close()
		<-f.done
	})
	return f
}

func qid(q []byte) int { return int(binary.BigEndian.Uint16(q)) }

func TestResolveAnswer(t *testing.T) {
	srv := startServer(t, func(q []byte, send func([]byte), _ *net.UDPAddr) {
		send(message(qid(q), 0x8180, [][]byte{q[12:]}, [][]byte{record(ptr(12), 1, 60, []byte{127, 0, 0, 9})}))
	})
	res, err := Resolve(srv.addr, 0x4242, "svc.test", TypeA, time.Second)
	if err != nil {
		t.Fatal(err)
	}
	if res.ID != 0x4242 || res.RCode != 0 {
		t.Fatalf("%+v", res)
	}
	if got := AddressesFor(res, "svc.test", TypeA); !reflect.DeepEqual(got, []string{"127.0.0.9"}) {
		t.Fatalf("%v", got)
	}
	want, _ := BuildQuery(0x4242, "svc.test", TypeA, true)
	if seen := srv.queries(); len(seen) != 1 || !bytes.Equal(seen[0], want) {
		t.Fatalf("server saw %v", seen)
	}
}

func TestResolvePassesType(t *testing.T) {
	srv := startServer(t, func(q []byte, send func([]byte), _ *net.UDPAddr) {
		send(message(qid(q), 0x8180, [][]byte{q[12:]}, [][]byte{record(ptr(12), 28, 1, make([]byte, 16))}))
	})
	res, err := Resolve(srv.addr, 5, "v6.test", TypeAAAA, time.Second)
	if err != nil || res.Answers[0].Type != TypeAAAA {
		t.Fatalf("%+v %v", res, err)
	}
	q := srv.queries()[0]
	if binary.BigEndian.Uint16(q[len(q)-4:]) != 28 {
		t.Fatal("query type not AAAA")
	}
}

func TestResolveNXDOMAINIsAResponse(t *testing.T) {
	srv := startServer(t, func(q []byte, send func([]byte), _ *net.UDPAddr) {
		send(message(qid(q), 0x8183, [][]byte{q[12:]}, nil))
	})
	res, err := Resolve(srv.addr, 9, "nope.test", TypeA, time.Second)
	if err != nil || res.RCode != 3 || len(res.Answers) != 0 {
		t.Fatalf("%+v %v", res, err)
	}
}

func TestResolveIgnoresWrongID(t *testing.T) {
	srv := startServer(t, func(q []byte, send func([]byte), _ *net.UDPAddr) {
		id := qid(q)
		send(message(id^1, 0x8180, [][]byte{q[12:]}, [][]byte{record(ptr(12), 1, 1, []byte{6, 6, 6, 6})}))
		send(message(id, 0x8180, [][]byte{q[12:]}, [][]byte{record(ptr(12), 1, 1, []byte{1, 2, 3, 4})}))
	})
	res, err := Resolve(srv.addr, 100, "spoof.test", TypeA, time.Second)
	if err != nil || len(res.Answers) != 1 || res.Answers[0].Data != "1.2.3.4" {
		t.Fatalf("%+v %v", res, err)
	}
}

func TestResolveIgnoresOtherSourcePort(t *testing.T) {
	evil := startServer(t, func([]byte, func([]byte), *net.UDPAddr) {})
	srv := startServer(t, func(q []byte, send func([]byte), from *net.UDPAddr) {
		id := qid(q)
		evil.conn.WriteToUDP(message(id, 0x8180, [][]byte{q[12:]}, [][]byte{record(ptr(12), 1, 1, []byte{6, 6, 6, 6})}), from)
		time.Sleep(20 * time.Millisecond)
		send(message(id, 0x8180, [][]byte{q[12:]}, [][]byte{record(ptr(12), 1, 1, []byte{1, 2, 3, 4})}))
	})
	res, err := Resolve(srv.addr, 3, "port.test", TypeA, time.Second)
	if err != nil || len(res.Answers) != 1 || res.Answers[0].Data != "1.2.3.4" {
		t.Fatalf("%+v %v", res, err)
	}
}

func TestResolveTimeout(t *testing.T) {
	srv := startServer(t, func([]byte, func([]byte), *net.UDPAddr) {})
	start := time.Now()
	_, err := Resolve(srv.addr, 1, "slow.test", TypeA, 50*time.Millisecond)
	if !errors.Is(err, ErrTimeout) {
		t.Fatalf("want ErrTimeout, got %v", err)
	}
	if time.Since(start) > time.Second {
		t.Fatal("took too long")
	}
}

func TestResolveMalformedReply(t *testing.T) {
	srv := startServer(t, func(q []byte, send func([]byte), _ *net.UDPAddr) {
		send(cat(q[:2], []byte{0x81, 0x80, 0, 1}))
	})
	_, err := Resolve(srv.addr, 2, "bad.test", TypeA, time.Second)
	if !errors.Is(err, ErrMalformed) {
		t.Fatalf("want ErrMalformed, got %v", err)
	}
}

func TestResolveInvalidNameSendsNothing(t *testing.T) {
	srv := startServer(t, func([]byte, func([]byte), *net.UDPAddr) {})
	if _, err := Resolve(srv.addr, 2, "a..b", TypeA, time.Second); err == nil {
		t.Fatal("want error")
	}
	if n := len(srv.queries()); n != 0 {
		t.Fatalf("server saw %d datagrams", n)
	}
}

func TestResolveManySequentialLookups(t *testing.T) {
	srv := startServer(t, func(q []byte, send func([]byte), _ *net.UDPAddr) {
		send(message(qid(q), 0x8180, [][]byte{q[12:]}, [][]byte{record(ptr(12), 1, 1, []byte{1, 1, 1, 1})}))
	})
	for i := 0; i < 20; i++ {
		res, err := Resolve(srv.addr, uint16(i), "loop.test", TypeA, time.Second)
		if err != nil || int(res.ID) != i {
			t.Fatalf("lookup %d: %+v %v", i, res, err)
		}
	}
}
