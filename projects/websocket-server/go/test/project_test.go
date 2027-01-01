package websocketserver

import (
	"bytes"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"regexp"
	"strings"
	"sync"
	"testing"
	"time"
)

var testMask = []byte{0x37, 0xfa, 0x21, 0x3d}

const testKey = "dGhlIHNhbXBsZSBub25jZQ=="

// guard turns a panic (the starter's TODO) into a test failure so the other tests still run.
func guard(t *testing.T) {
	if r := recover(); r != nil {
		t.Errorf("panic: %v", r)
	}
}

// ---- independent, minimal helpers used only by the tests ----

type rawOpts struct {
	fin     bool
	rsv     byte
	opcode  byte
	payload []byte
	mask    []byte
	lenForm int
}

func rawFrame(o rawOpts) []byte {
	n := len(o.payload)
	form := o.lenForm
	if form == 0 {
		switch {
		case n < 126:
			form = 7
		case n <= 0xffff:
			form = 16
		default:
			form = 64
		}
	}
	first := o.opcode | o.rsv
	if o.fin {
		first |= 0x80
	}
	out := []byte{first}
	var m byte
	if o.mask != nil {
		m = 0x80
	}
	switch form {
	case 7:
		out = append(out, m|byte(n))
	case 16:
		out = append(out, m|126, byte(n>>8), byte(n))
	default:
		out = append(out, m|127)
		out = binary.BigEndian.AppendUint64(out, uint64(n))
	}
	if o.mask != nil {
		out = append(out, o.mask...)
		for i, b := range o.payload {
			out = append(out, b^o.mask[i%4])
		}
		return out
	}
	return append(out, o.payload...)
}

// masked builds a final, masked frame.
func masked(opcode byte, payload []byte) []byte {
	return rawFrame(rawOpts{fin: true, opcode: opcode, payload: payload, mask: testMask})
}

func until(d time.Duration, cond func() bool) bool {
	end := time.Now().Add(d)
	for time.Now().Before(end) {
		if cond() {
			return true
		}
		time.Sleep(2 * time.Millisecond)
	}
	return cond()
}

func startHTTP(t *testing.T, h http.Handler) int {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	srv := &http.Server{Handler: h, ReadHeaderTimeout: 5 * time.Second, ErrorLog: log.New(io.Discard, "", 0)}
	go srv.Serve(ln)
	t.Cleanup(func() { srv.Close() })
	return ln.Addr().(*net.TCPAddr).Port
}

type clientFrame struct {
	fin     bool
	opcode  byte
	payload []byte
}

// client is a raw socket client that collects the HTTP head and unmasked server frames.
type client struct {
	conn   net.Conn
	mu     sync.Mutex
	head   string
	hasHd  bool
	frames []clientFrame
	closed bool
	buf    []byte
}

type openOpts struct {
	headers map[string]string // a value of "-" removes the header
	method  string
	key     string
}

func open(t *testing.T, port int, o openOpts) *client {
	t.Helper()
	nc, err := net.DialTimeout("tcp", fmt.Sprintf("127.0.0.1:%d", port), 5*time.Second)
	if err != nil {
		t.Fatal(err)
	}
	c := &client{conn: nc}
	t.Cleanup(func() { nc.Close() })
	if o.method == "" {
		o.method = "GET"
	}
	if o.key == "" {
		o.key = testKey
	}
	lines := [][2]string{{"Host", "localhost"}, {"Upgrade", "websocket"}, {"Connection", "Upgrade"}, {"Sec-WebSocket-Key", o.key}, {"Sec-WebSocket-Version", "13"}}
	var req strings.Builder
	fmt.Fprintf(&req, "%s /chat HTTP/1.1\r\n", o.method)
	for _, l := range lines {
		v, override := o.headers[l[0]]
		if override {
			if v == "-" {
				continue
			}
			l[1] = v
		}
		fmt.Fprintf(&req, "%s: %s\r\n", l[0], l[1])
	}
	req.WriteString("\r\n")
	if _, err := nc.Write([]byte(req.String())); err != nil {
		t.Fatal(err)
	}
	go c.read()
	return c
}

func (c *client) read() {
	buf := make([]byte, 64*1024)
	for {
		n, err := c.conn.Read(buf)
		c.mu.Lock()
		c.buf = append(c.buf, buf[:n]...)
		c.parse()
		if err != nil {
			c.closed = true
			c.mu.Unlock()
			return
		}
		c.mu.Unlock()
	}
}

// parse must be called with c.mu held.
func (c *client) parse() {
	if !c.hasHd {
		end := bytes.Index(c.buf, []byte("\r\n\r\n"))
		if end == -1 {
			return
		}
		c.head = string(c.buf[:end])
		c.hasHd = true
		c.buf = c.buf[end+4:]
	}
	for {
		b := c.buf
		if len(b) < 2 {
			return
		}
		n := int(b[1] & 0x7f)
		off := 2
		if n == 126 {
			if len(b) < 4 {
				return
			}
			n = int(binary.BigEndian.Uint16(b[2:]))
			off = 4
		} else if n == 127 {
			if len(b) < 10 {
				return
			}
			n = int(binary.BigEndian.Uint64(b[2:]))
			off = 10
		}
		if len(b) < off+n {
			return
		}
		c.frames = append(c.frames, clientFrame{b[0]&0x80 != 0, b[0] & 0xf, append([]byte(nil), b[off:off+n]...)})
		c.buf = b[off+n:]
	}
}

func (c *client) Head() (string, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.head, c.hasHd
}

func (c *client) hasHead() bool { _, ok := c.Head(); return ok }

func (c *client) isClosed() bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.closed
}

func (c *client) frameCount() int {
	c.mu.Lock()
	defer c.mu.Unlock()
	return len(c.frames)
}

func (c *client) snapshot() []clientFrame {
	c.mu.Lock()
	defer c.mu.Unlock()
	return append([]clientFrame(nil), c.frames...)
}

func (c *client) frameWith(opcode byte) *clientFrame {
	for _, f := range c.snapshot() {
		if f.opcode == opcode {
			f := f
			return &f
		}
	}
	return nil
}

func (c *client) send(t *testing.T, b []byte) {
	t.Helper()
	if _, err := c.conn.Write(b); err != nil {
		t.Fatal(err)
	}
}

func (c *client) waitHead(t *testing.T) string {
	t.Helper()
	if !until(2*time.Second, c.hasHead) {
		t.Fatal("no HTTP response head")
	}
	h, _ := c.Head()
	return h
}

func closeCode(t *testing.T, f *clientFrame) int {
	t.Helper()
	if f == nil || len(f.payload) < 2 {
		t.Fatalf("missing close frame: %+v", f)
	}
	return int(binary.BigEndian.Uint16(f.payload))
}

// ---------------------------------------------------------------- unit tests

func TestAcceptKeyMatchesRFC6455Example(t *testing.T) {
	defer guard(t)
	if got := AcceptKey(testKey); got != "s3pPLMBiTxaQ9kYGzzhZRbK+xOo=" {
		t.Fatalf("got %q", got)
	}
}

func TestEncodeFrameShortUnmaskedTextFrame(t *testing.T) {
	defer guard(t)
	got := EncodeFrame(Frame{Fin: true, Opcode: OpText, Payload: []byte("Hi")}, nil)
	if !bytes.Equal(got, []byte{0x81, 0x02, 0x48, 0x69}) {
		t.Fatalf("got % x", got)
	}
}

func TestEncodeFrameMaskedMatchesRFCExample(t *testing.T) {
	defer guard(t)
	got := EncodeFrame(Frame{Fin: true, Opcode: OpText, Payload: []byte("Hello")}, []byte{0x37, 0xfa, 0x21, 0x3d})
	want := []byte{0x81, 0x85, 0x37, 0xfa, 0x21, 0x3d, 0x7f, 0x9f, 0x4d, 0x51, 0x58}
	if !bytes.Equal(got, want) {
		t.Fatalf("got % x", got)
	}
}

func TestEncodeFrameUsesShortestLengthForm(t *testing.T) {
	defer guard(t)
	enc := func(n int) []byte {
		return EncodeFrame(Frame{Fin: true, Opcode: OpBinary, Payload: make([]byte, n)}, nil)
	}
	if f := enc(125); f[1] != 125 {
		t.Fatalf("125: %d", f[1])
	}
	f := enc(126)
	if f[1] != 126 || binary.BigEndian.Uint16(f[2:]) != 126 || len(f) != 130 {
		t.Fatalf("126: % x len %d", f[:4], len(f))
	}
	f = enc(70000)
	if f[1] != 127 || binary.BigEndian.Uint64(f[2:]) != 70000 || len(f) != 70010 {
		t.Fatalf("70000: % x len %d", f[:10], len(f))
	}
	if f := enc(65535); f[1] != 126 {
		t.Fatalf("65535: %d", f[1])
	}
}

func TestEncodeFrameFinFlagAndControlOpcodes(t *testing.T) {
	defer guard(t)
	if b := EncodeFrame(Frame{Fin: false, Opcode: OpText, Payload: []byte("a")}, nil); b[0] != 0x01 {
		t.Fatalf("fin=false: %#x", b[0])
	}
	if b := EncodeFrame(Frame{Fin: true, Opcode: OpPing}, nil); b[0] != 0x89 {
		t.Fatalf("ping: %#x", b[0])
	}
	if b := EncodeFrame(Frame{Fin: true, Opcode: OpClose}, nil); len(b) != 2 {
		t.Fatalf("close: len %d", len(b))
	}
}

func TestFrameParserDecodesMaskedFramesOfEveryLengthForm(t *testing.T) {
	defer guard(t)
	for _, size := range []int{0, 1, 125, 126, 300, 65535, 65536, 100000} {
		payload := bytes.Repeat([]byte("a"), size)
		p := NewFrameParser(true, 1<<20)
		frames, err := p.Push(masked(OpBinary, payload))
		if err != nil || len(frames) != 1 {
			t.Fatalf("size %d: %v %d", size, err, len(frames))
		}
		f := frames[0]
		if f.Opcode != OpBinary || !f.Fin || !bytes.Equal(f.Payload, payload) {
			t.Fatalf("size %d: wrong frame", size)
		}
	}
}

func TestFrameParserByteAtATimeAndSeveralFramesPerChunk(t *testing.T) {
	defer guard(t)
	var data []byte
	data = append(data, masked(OpText, []byte("one"))...)
	data = append(data, masked(OpText, bytes.Repeat([]byte("b"), 200))...)
	data = append(data, masked(OpPing, []byte("p"))...)
	slow := NewFrameParser(true, DefaultMaxPayload)
	var ops []byte
	for i := range data {
		frames, err := slow.Push(data[i : i+1])
		if err != nil {
			t.Fatal(err)
		}
		for _, f := range frames {
			ops = append(ops, f.Opcode)
		}
	}
	if !bytes.Equal(ops, []byte{1, 1, 9}) {
		t.Fatalf("opcodes %v", ops)
	}
	fast, err := NewFrameParser(true, DefaultMaxPayload).Push(data)
	if err != nil || len(fast) != 3 || string(fast[0].Payload) != "one" {
		t.Fatalf("fast: %v %d", err, len(fast))
	}
}

func TestFrameParserPreservesFinFalseAndContinuation(t *testing.T) {
	defer guard(t)
	data := append(rawFrame(rawOpts{opcode: OpText, payload: []byte("he"), mask: testMask}), masked(OpContinuation, []byte("llo"))...)
	frames, err := NewFrameParser(true, DefaultMaxPayload).Push(data)
	if err != nil || len(frames) != 2 {
		t.Fatalf("%v %d", err, len(frames))
	}
	if frames[0].Fin || frames[0].Opcode != 1 || !frames[1].Fin || frames[1].Opcode != 0 {
		t.Fatalf("got %+v", frames)
	}
}

func protoCode(t *testing.T, err error) int {
	t.Helper()
	pe, ok := err.(*ProtocolError)
	if !ok {
		t.Fatalf("want *ProtocolError, got %T %v", err, err)
	}
	return pe.Code
}

func TestFrameParserAcceptsUnmaskedOnlyWhenRequireMaskIsFalse(t *testing.T) {
	defer guard(t)
	unmasked := rawFrame(rawOpts{fin: true, opcode: OpText, payload: []byte("x")})
	_, err := NewFrameParser(true, DefaultMaxPayload).Push(unmasked)
	if code := protoCode(t, err); code != 1002 {
		t.Fatalf("code %d", code)
	}
	frames, err := NewFrameParser(false, DefaultMaxPayload).Push(unmasked)
	if err != nil || len(frames) != 1 || string(frames[0].Payload) != "x" {
		t.Fatalf("%v %v", err, frames)
	}
}

func TestFrameParserProtocolViolations(t *testing.T) {
	defer guard(t)
	bad := map[string][]byte{
		"RSV1 set":                 rawFrame(rawOpts{fin: true, rsv: 0x40, opcode: OpText, mask: testMask}),
		"unknown opcode":           rawFrame(rawOpts{fin: true, opcode: 0x3, mask: testMask}),
		"fragmented ping":          rawFrame(rawOpts{opcode: OpPing, mask: testMask}),
		"oversized ping":           rawFrame(rawOpts{fin: true, opcode: OpPing, payload: make([]byte, 126), mask: testMask, lenForm: 16}),
		"top bit of 64-bit length": append([]byte{0x82, 0xff, 0x80, 0, 0, 0, 0, 0, 0, 0}, testMask...),
	}
	for name, data := range bad {
		_, err := NewFrameParser(true, DefaultMaxPayload).Push(data)
		if code := protoCode(t, err); code != 1002 {
			t.Errorf("%s: code %d", name, code)
		}
	}
}

func TestFrameParserRejectsOversizedPayloadsFromTheHeaderAlone(t *testing.T) {
	defer guard(t)
	header := append([]byte{0x82, 0x80 | 126, 0x27, 0x10}, testMask...) // announces 10000 bytes, sends none
	_, err := NewFrameParser(true, 1000).Push(header)
	if code := protoCode(t, err); code != 1009 {
		t.Fatalf("code %d", code)
	}
	huge := append([]byte{0x82, 0x80 | 127, 0, 0, 0, 1, 0, 0, 0, 0}, testMask...)
	_, err = NewFrameParser(true, 1000).Push(huge)
	if code := protoCode(t, err); code != 1009 {
		t.Fatalf("code %d", code)
	}
}

// ---------------------------------------------------------------- handshake

func TestHandshakeValidUpgradeGets101(t *testing.T) {
	defer guard(t)
	var mu sync.Mutex
	connected := 0
	port := startHTTP(t, NewWebSocketServer(Options{OnConnection: func(*Conn, *http.Request) { mu.Lock(); connected++; mu.Unlock() }}))
	c := open(t, port, openOpts{})
	head := c.waitHead(t)
	if !strings.HasPrefix(head, "HTTP/1.1 101 ") {
		t.Fatalf("head %q", head)
	}
	if !regexp.MustCompile(`(?i)Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK\+xOo=`).MatchString(head) {
		t.Fatalf("accept missing: %q", head)
	}
	if !regexp.MustCompile(`(?i)Upgrade: websocket`).MatchString(head) {
		t.Fatalf("upgrade missing: %q", head)
	}
	mu.Lock()
	defer mu.Unlock()
	if connected != 1 {
		t.Fatalf("connected %d", connected)
	}
}

func TestHandshakeBadRequestsAreRejectedAndSocketClosed(t *testing.T) {
	defer guard(t)
	port := startHTTP(t, NewWebSocketServer(Options{OnConnection: func(*Conn, *http.Request) { t.Error("must not connect") }}))
	cases := []struct {
		name   string
		opts   openOpts
		status int
	}{
		{"missing key", openOpts{headers: map[string]string{"Sec-WebSocket-Key": "-"}}, 400},
		{"short key", openOpts{key: "short"}, 400},
		{"8-byte key", openOpts{key: base64.StdEncoding.EncodeToString(make([]byte, 8))}, 400},
		{"wrong upgrade", openOpts{headers: map[string]string{"Upgrade": "h2c"}}, 400},
		{"old version", openOpts{headers: map[string]string{"Sec-WebSocket-Version": "8"}}, 426},
		{"POST", openOpts{method: "POST"}, 400},
	}
	for _, tc := range cases {
		c := open(t, port, tc.opts)
		if !until(2*time.Second, c.isClosed) {
			t.Fatalf("%s: socket not closed", tc.name)
		}
		head, _ := c.Head()
		if !strings.HasPrefix(head, fmt.Sprintf("HTTP/1.1 %d ", tc.status)) {
			t.Errorf("%s: head %q", tc.name, head)
		}
	}
}

func TestHandshake426AdvertisesSupportedVersion(t *testing.T) {
	defer guard(t)
	port := startHTTP(t, NewWebSocketServer(Options{}))
	c := open(t, port, openOpts{headers: map[string]string{"Sec-WebSocket-Version": "12"}})
	until(2*time.Second, c.isClosed)
	head, _ := c.Head()
	if !regexp.MustCompile(`(?i)Sec-WebSocket-Version: 13`).MatchString(head) {
		t.Fatalf("head %q", head)
	}
}

// ---------------------------------------------------------------- connections

type echoEvents struct {
	mu     sync.Mutex
	conn   *Conn
	last   string
	lastB  bool
	closes []int
	reason []string
}

func (e *echoEvents) getConn() *Conn { e.mu.Lock(); defer e.mu.Unlock(); return e.conn }
func (e *echoEvents) codes() []int {
	e.mu.Lock()
	defer e.mu.Unlock()
	return append([]int(nil), e.closes...)
}
func (e *echoEvents) lastMsg() string {
	e.mu.Lock()
	defer e.mu.Unlock()
	return e.last
}

func echoServer(t *testing.T, maxPayload int) (int, *echoEvents) {
	t.Helper()
	ev := &echoEvents{}
	port := startHTTP(t, NewWebSocketServer(Options{MaxPayload: maxPayload, OnConnection: func(conn *Conn, _ *http.Request) {
		ev.mu.Lock()
		ev.conn = conn
		ev.mu.Unlock()
		conn.OnMessage = func(data []byte, isBinary bool) {
			ev.mu.Lock()
			ev.last, ev.lastB = string(data), isBinary
			ev.mu.Unlock()
			if isBinary {
				conn.SendBinary(data)
			} else {
				conn.SendText(string(data))
			}
		}
		conn.OnClose = func(code int, reason string) {
			ev.mu.Lock()
			ev.closes = append(ev.closes, code)
			ev.reason = append(ev.reason, reason)
			ev.mu.Unlock()
		}
	}}))
	return port, ev
}

func connect(t *testing.T, port int) *client {
	t.Helper()
	c := open(t, port, openOpts{})
	c.waitHead(t)
	return c
}

func TestEchoTextAndBinaryKeepTheirType(t *testing.T) {
	defer guard(t)
	port, _ := echoServer(t, 0)
	c := connect(t, port)
	c.send(t, masked(OpText, []byte("héllo")))
	c.send(t, masked(OpBinary, []byte{0, 1, 2, 255}))
	if !until(2*time.Second, func() bool { return c.frameCount() >= 2 }) {
		t.Fatal("no echo")
	}
	f := c.snapshot()
	if f[0].opcode != OpText || string(f[0].payload) != "héllo" {
		t.Fatalf("text frame %+v", f[0])
	}
	if f[1].opcode != OpBinary || !bytes.Equal(f[1].payload, []byte{0, 1, 2, 255}) {
		t.Fatalf("binary frame %+v", f[1])
	}
}

func TestServerFramesAreNeverMasked(t *testing.T) {
	defer guard(t)
	port, _ := echoServer(t, 0)
	c := connect(t, port)
	c.send(t, masked(OpText, []byte("x")))
	if !until(2*time.Second, func() bool { return c.frameCount() >= 1 }) {
		t.Fatal("no echo")
	}
	// The raw client parser assumes unmasked frames; a masked reply would have produced garbage lengths.
	if string(c.snapshot()[0].payload) != "x" {
		t.Fatalf("payload %q", c.snapshot()[0].payload)
	}
}

func TestFragmentedMessagesAreReassembledWithPingInTheMiddle(t *testing.T) {
	defer guard(t)
	port, ev := echoServer(t, 0)
	c := connect(t, port)
	c.send(t, rawFrame(rawOpts{opcode: OpText, payload: []byte("Hel"), mask: testMask}))
	c.send(t, masked(OpPing, []byte("mid")))
	c.send(t, rawFrame(rawOpts{opcode: OpContinuation, payload: []byte("lo "), mask: testMask}))
	c.send(t, masked(OpContinuation, []byte("world")))
	if !until(2*time.Second, func() bool { return c.frameWith(OpText) != nil }) {
		t.Fatal("no echo")
	}
	if got := ev.lastMsg(); got != "Hello world" {
		t.Fatalf("message %q", got)
	}
	pong := c.frameWith(OpPong)
	if pong == nil || string(pong.payload) != "mid" {
		t.Fatalf("pong %+v", pong)
	}
}

func TestPingGetsPongAndPongsAreIgnored(t *testing.T) {
	defer guard(t)
	port, _ := echoServer(t, 0)
	c := connect(t, port)
	c.send(t, masked(OpPong, []byte("unsolicited")))
	c.send(t, masked(OpPing, []byte("abc")))
	if !until(2*time.Second, func() bool { return c.frameCount() >= 1 }) {
		t.Fatal("no pong")
	}
	time.Sleep(30 * time.Millisecond)
	f := c.snapshot()
	if len(f) != 1 || f[0].opcode != OpPong || string(f[0].payload) != "abc" {
		t.Fatalf("frames %+v", f)
	}
}

func TestConnPingSendsPingFrame(t *testing.T) {
	defer guard(t)
	port, ev := echoServer(t, 0)
	c := connect(t, port)
	if !until(2*time.Second, func() bool { return ev.getConn() != nil }) {
		t.Fatal("no connection")
	}
	ev.getConn().Ping([]byte("hb"))
	if !until(2*time.Second, func() bool { return c.frameCount() >= 1 }) {
		t.Fatal("no ping")
	}
	f := c.snapshot()[0]
	if f.opcode != OpPing || string(f.payload) != "hb" {
		t.Fatalf("frame %+v", f)
	}
}

func TestCloseHandshakeFromClientEchoesCodeAndCallsOnCloseOnce(t *testing.T) {
	defer guard(t)
	port, ev := echoServer(t, 0)
	c := connect(t, port)
	c.send(t, masked(OpClose, append([]byte{0x03, 0xe9}, "bye"...))) // 1001
	if !until(2*time.Second, c.isClosed) {
		t.Fatal("socket not closed")
	}
	if code := closeCode(t, c.frameWith(OpClose)); code != 1001 {
		t.Fatalf("echoed code %d", code)
	}
	if !until(time.Second, func() bool { return len(ev.codes()) >= 1 }) {
		t.Fatal("OnClose not called")
	}
	time.Sleep(20 * time.Millisecond)
	ev.mu.Lock()
	defer ev.mu.Unlock()
	if len(ev.closes) != 1 || ev.closes[0] != 1001 || ev.reason[0] != "bye" {
		t.Fatalf("closes %v %v", ev.closes, ev.reason)
	}
}

func TestServerInitiatedCloseSendsFrameThenEndsOncePeerAnswers(t *testing.T) {
	defer guard(t)
	port, ev := echoServer(t, 0)
	c := connect(t, port)
	if !until(2*time.Second, func() bool { return ev.getConn() != nil }) {
		t.Fatal("no connection")
	}
	ev.getConn().Close(1000, "done")
	if !until(2*time.Second, func() bool { return c.frameWith(OpClose) != nil }) {
		t.Fatal("no close frame")
	}
	f := c.frameWith(OpClose)
	if closeCode(t, f) != 1000 || string(f.payload[2:]) != "done" {
		t.Fatalf("close frame %+v", f)
	}
	c.send(t, masked(OpClose, f.payload[:2]))
	if !until(2*time.Second, c.isClosed) {
		t.Fatal("socket not closed")
	}
	if !until(time.Second, func() bool { return len(ev.codes()) >= 1 }) {
		t.Fatal("OnClose not called")
	}
	if codes := ev.codes(); len(codes) != 1 || codes[0] != 1000 {
		t.Fatalf("codes %v", codes)
	}
}

func TestAbruptTCPCloseReports1006(t *testing.T) {
	defer guard(t)
	port, ev := echoServer(t, 0)
	c := connect(t, port)
	c.conn.Close()
	if !until(2*time.Second, func() bool { return len(ev.codes()) >= 1 }) {
		t.Fatal("OnClose not called")
	}
	time.Sleep(50 * time.Millisecond)
	if codes := ev.codes(); len(codes) != 1 || codes[0] != 1006 {
		t.Fatalf("codes %v", codes)
	}
}

func TestInvalidUTF8TextClosesWith1007(t *testing.T) {
	defer guard(t)
	port, ev := echoServer(t, 0)
	c := connect(t, port)
	c.send(t, masked(OpText, []byte{0xff, 0xfe, 0xfd}))
	if !until(2*time.Second, func() bool { return c.frameWith(OpClose) != nil }) {
		t.Fatal("no close frame")
	}
	if code := closeCode(t, c.frameWith(OpClose)); code != 1007 {
		t.Fatalf("code %d", code)
	}
	if !until(2*time.Second, c.isClosed) {
		t.Fatal("socket not closed")
	}
	if !until(time.Second, func() bool { return len(ev.codes()) >= 1 }) || ev.codes()[0] != 1007 {
		t.Fatalf("codes %v", ev.codes())
	}
}

func TestProtocolErrorUnmaskedClientFrameClosesWith1002(t *testing.T) {
	defer guard(t)
	port, ev := echoServer(t, 0)
	c := connect(t, port)
	c.send(t, rawFrame(rawOpts{fin: true, opcode: OpText, payload: []byte("x")}))
	if !until(2*time.Second, func() bool { return c.frameWith(OpClose) != nil }) {
		t.Fatal("no close frame")
	}
	if code := closeCode(t, c.frameWith(OpClose)); code != 1002 {
		t.Fatalf("code %d", code)
	}
	if !until(2*time.Second, c.isClosed) {
		t.Fatal("socket not closed")
	}
	if !until(time.Second, func() bool { return len(ev.codes()) >= 1 }) {
		t.Fatal("OnClose not called")
	}
	time.Sleep(20 * time.Millisecond)
	if len(ev.codes()) != 1 {
		t.Fatalf("codes %v", ev.codes())
	}
}

func TestMessagesAboveMaxPayloadCloseWith1009(t *testing.T) {
	defer guard(t)
	port, _ := echoServer(t, 100)
	c := connect(t, port)
	c.send(t, masked(OpBinary, make([]byte, 500)))
	if !until(2*time.Second, func() bool { return c.frameWith(OpClose) != nil }) {
		t.Fatal("no close frame")
	}
	if code := closeCode(t, c.frameWith(OpClose)); code != 1009 {
		t.Fatalf("code %d", code)
	}
}

func TestFragmentsBeyondMaxPayloadCloseWith1009(t *testing.T) {
	defer guard(t)
	port, _ := echoServer(t, 100)
	c := connect(t, port)
	c.send(t, rawFrame(rawOpts{opcode: OpBinary, payload: make([]byte, 60), mask: testMask}))
	c.send(t, rawFrame(rawOpts{opcode: OpContinuation, payload: make([]byte, 60), mask: testMask}))
	if !until(2*time.Second, func() bool { return c.frameWith(OpClose) != nil }) {
		t.Fatal("no close frame")
	}
	if code := closeCode(t, c.frameWith(OpClose)); code != 1009 {
		t.Fatalf("code %d", code)
	}
}

func TestContinuationWithoutStartIsProtocolError(t *testing.T) {
	defer guard(t)
	port, _ := echoServer(t, 0)
	c := connect(t, port)
	c.send(t, masked(OpContinuation, []byte("x")))
	if !until(2*time.Second, func() bool { return c.frameWith(OpClose) != nil }) {
		t.Fatal("no close frame")
	}
	if code := closeCode(t, c.frameWith(OpClose)); code != 1002 {
		t.Fatalf("code %d", code)
	}
}

func TestLargeMessagesRoundTrip64BitLengthForm(t *testing.T) {
	defer guard(t)
	port, _ := echoServer(t, 0)
	c := connect(t, port)
	c.send(t, masked(OpBinary, bytes.Repeat([]byte("A"), 200_000)))
	if !until(3*time.Second, func() bool { return c.frameCount() >= 1 }) {
		t.Fatal("no echo")
	}
	if n := len(c.snapshot()[0].payload); n != 200_000 {
		t.Fatalf("payload %d bytes", n)
	}
}

// ---------------------------------------------------------------- chat

type chatClient struct {
	t *testing.T
	c *client
}

func newChatClient(t *testing.T, port int, name, room string) *chatClient {
	t.Helper()
	c := open(t, port, openOpts{})
	if head := c.waitHead(t); !strings.HasPrefix(head, "HTTP/1.1 101") {
		t.Fatalf("handshake failed: %q", head)
	}
	cc := &chatClient{t, c}
	if name != "" {
		cc.send(map[string]any{"type": "join", "room": room, "name": name})
	}
	return cc
}

func (cc *chatClient) sendText(s string) { cc.t.Helper(); cc.c.send(cc.t, masked(OpText, []byte(s))) }
func (cc *chatClient) send(v map[string]any) {
	cc.t.Helper()
	b, _ := json.Marshal(v)
	cc.sendText(string(b))
}
func (cc *chatClient) close() { cc.c.send(cc.t, masked(OpClose, []byte{0x03, 0xe8})) }

func (cc *chatClient) inbox() []map[string]any {
	var out []map[string]any
	for _, f := range cc.c.snapshot() {
		if f.opcode != OpText {
			continue
		}
		var m map[string]any
		if err := json.Unmarshal(f.payload, &m); err != nil {
			cc.t.Fatalf("server sent invalid JSON %q", f.payload)
		}
		out = append(out, m)
	}
	return out
}

func (cc *chatClient) wait(pred func(map[string]any) bool) map[string]any {
	cc.t.Helper()
	var found map[string]any
	ok := until(2*time.Second, func() bool {
		for _, m := range cc.inbox() {
			if pred(m) {
				found = m
				return true
			}
		}
		return false
	})
	if !ok {
		cc.t.Fatalf("timeout waiting for message; inbox=%v", cc.inbox())
	}
	return found
}

func ofType(typ string) func(map[string]any) bool {
	return func(m map[string]any) bool { return m["type"] == typ }
}

func errorMatching(pattern string) func(map[string]any) bool {
	re := regexp.MustCompile(pattern)
	return func(m map[string]any) bool {
		s, _ := m["message"].(string)
		return m["type"] == "error" && re.MatchString(s)
	}
}

func sameJSON(t *testing.T, got map[string]any, want string) {
	t.Helper()
	var w map[string]any
	if err := json.Unmarshal([]byte(want), &w); err != nil {
		t.Fatal(err)
	}
	g, _ := json.Marshal(got)
	e, _ := json.Marshal(w)
	if string(g) != string(e) {
		t.Fatalf("got %s want %s", g, e)
	}
}

func TestChatClientsJoinTalkAndSeeOthers(t *testing.T) {
	defer guard(t)
	port := startHTTP(t, NewChatServer())
	ann := newChatClient(t, port, "ann", "lobby")
	sameJSON(t, ann.wait(ofType("joined")), `{"type":"joined","room":"lobby","members":["ann"]}`)

	bo := newChatClient(t, port, "bo", "lobby")
	members, _ := bo.wait(ofType("joined"))["members"].([]any)
	if len(members) != 2 {
		t.Fatalf("members %v", members)
	}
	sameJSON(t, ann.wait(ofType("joined-notice")), `{"type":"joined-notice","name":"bo"}`)

	bo.send(map[string]any{"type": "say", "text": "hello ann"})
	want := `{"type":"message","room":"lobby","from":"bo","text":"hello ann"}`
	sameJSON(t, ann.wait(ofType("message")), want)
	sameJSON(t, bo.wait(ofType("message")), want)
}

func TestChatRoomsAreIsolatedAndLeavingIsAnnounced(t *testing.T) {
	defer guard(t)
	port := startHTTP(t, NewChatServer())
	a := newChatClient(t, port, "ann", "r1")
	b := newChatClient(t, port, "bo", "r1")
	c := newChatClient(t, port, "cy", "r2")
	for _, x := range []*chatClient{a, b, c} {
		x.wait(ofType("joined"))
	}
	a.send(map[string]any{"type": "say", "text": "only r1"})
	b.wait(ofType("message"))
	time.Sleep(50 * time.Millisecond)
	for _, m := range c.inbox() {
		if m["type"] == "message" {
			t.Fatalf("room r2 received %v", m)
		}
	}
	b.close()
	sameJSON(t, a.wait(ofType("left")), `{"type":"left","name":"bo"}`)
}

func TestChatValidationErrorsKeepConnectionUsable(t *testing.T) {
	defer guard(t)
	port := startHTTP(t, NewChatServer())
	a := newChatClient(t, port, "ann", "lobby")
	b := newChatClient(t, port, "", "")
	a.wait(ofType("joined"))

	b.sendText("{not json")
	b.wait(ofType("error"))
	b.send(map[string]any{"type": "say", "text": "too early"})
	b.wait(errorMatching("join"))
	b.send(map[string]any{"type": "join", "room": "lobby", "name": "ann"})
	b.wait(errorMatching("taken"))
	b.send(map[string]any{"type": "join", "room": "lobby", "name": "bo"})
	b.wait(ofType("joined"))
	b.send(map[string]any{"type": "join", "room": "other", "name": "bo2"})
	b.wait(errorMatching("already"))
	b.send(map[string]any{"type": "say", "text": strings.Repeat("x", 501)})
	b.wait(errorMatching("500"))
	b.send(map[string]any{"type": "say", "text": "still works"})
	b.wait(ofType("message"))
	if b.c.isClosed() || b.c.frameWith(OpClose) != nil {
		t.Fatal("connection must stay open")
	}
}
