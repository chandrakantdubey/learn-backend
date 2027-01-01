package lesson

import (
	"bytes"
	"errors"
	"io"
	"net"
	"syscall"
	"testing"
	"time"
)

const wait = 2 * time.Second

func within(d time.Duration) Deadline { return NewDeadline(d, nil) }
func expired() Deadline               { return NewDeadline(-time.Second, nil) }

// listen starts a server on port 0. Accepted connections are closed at the end of the test.
func listen(t *testing.T) net.Listener {
	t.Helper()
	l, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { l.Close() })
	return l
}

func accept(t *testing.T, l net.Listener) net.Conn {
	t.Helper()
	l.(*net.TCPListener).SetDeadline(time.Now().Add(wait))
	c, err := l.Accept()
	if err != nil {
		t.Fatalf("accept: %v", err)
	}
	t.Cleanup(func() { c.Close() })
	return c
}

// pair returns a connected client, its reader and the server-side connection.
func pair(t *testing.T) (net.Conn, *Reader, net.Conn) {
	t.Helper()
	l := listen(t)
	client, err := net.Dial("tcp", l.Addr().String())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { client.Close() })
	peer := accept(t, l)
	return client, NewReader(client), peer
}

// later writes data after a delay. The connection may be closed by then: errors are ignored.
func later(d time.Duration, c net.Conn, data string) {
	time.AfterFunc(d, func() { c.Write([]byte(data)) })
}

// reset closes with SO_LINGER 0 so the kernel sends RST instead of FIN.
func reset(c net.Conn) {
	c.(*net.TCPConn).SetLinger(0)
	c.Close()
}

func write(t *testing.T, c net.Conn, s string) {
	t.Helper()
	if _, err := c.Write([]byte(s)); err != nil {
		t.Fatal(err)
	}
}

func mustRead(t *testing.T, r *Reader, n int, d Deadline) string {
	t.Helper()
	b, err := r.ReadExactly(n, d)
	if err != nil {
		t.Fatalf("ReadExactly(%d): %v", n, err)
	}
	return string(b)
}

func mustLine(t *testing.T, r *Reader, d Deadline) string {
	t.Helper()
	s, err := r.ReadLine(d, 1024)
	if err != nil {
		t.Fatalf("ReadLine: %v", err)
	}
	return s
}

func wantClosed(t *testing.T, err error, partial string) {
	t.Helper()
	var ce *ClosedError
	if !errors.As(err, &ce) {
		t.Fatalf("want *ClosedError, got %v", err)
	}
	if string(ce.Partial) != partial {
		t.Fatalf("partial = %q, want %q", ce.Partial, partial)
	}
}

func TestDeadlineCountsDownOnTheInjectedClock(t *testing.T) {
	now := time.Unix(1000, 0)
	d := NewDeadline(100*time.Millisecond, func() time.Time { return now })
	if d.Remaining() != 100*time.Millisecond || d.Expired() {
		t.Fatalf("fresh: %v %v", d.Remaining(), d.Expired())
	}
	now = now.Add(60 * time.Millisecond)
	if d.Remaining() != 40*time.Millisecond {
		t.Fatalf("remaining = %v", d.Remaining())
	}
	now = now.Add(40 * time.Millisecond)
	if d.Remaining() != 0 || !d.Expired() {
		t.Fatalf("at the limit: %v %v", d.Remaining(), d.Expired())
	}
	now = now.Add(time.Hour)
	if d.Remaining() != 0 {
		t.Fatalf("must not go negative: %v", d.Remaining())
	}
}

func TestChildNeverOutlivesItsParent(t *testing.T) {
	now := time.Unix(0, 0)
	clock := func() time.Time { return now }
	parent := NewDeadline(100*time.Millisecond, clock)
	if got := parent.Child(30 * time.Millisecond).Remaining(); got != 30*time.Millisecond {
		t.Fatalf("child(30) = %v", got)
	}
	if got := parent.Child(time.Second).Remaining(); got != 100*time.Millisecond {
		t.Fatalf("child(1s) = %v", got)
	}
	now = now.Add(80 * time.Millisecond)
	if got := parent.Child(time.Second).Remaining(); got != 20*time.Millisecond {
		t.Fatalf("child after 80ms = %v", got)
	}
	now = time.Unix(0, 0)
	child := parent.Child(50 * time.Millisecond)
	now = now.Add(50 * time.Millisecond)
	if !child.Expired() || parent.Expired() {
		t.Fatalf("child expired=%v parent expired=%v", child.Expired(), parent.Expired())
	}
	now = now.Add(time.Second)
	if !parent.Child(time.Millisecond).Expired() {
		t.Fatal("child of an expired parent must be expired")
	}
}

func TestReadExactlyAssemblesChunks(t *testing.T) {
	_, r, peer := pair(t)
	write(t, peer, "ab")
	later(10*time.Millisecond, peer, "cde")
	if got := mustRead(t, r, 5, within(wait)); got != "abcde" {
		t.Fatalf("got %q", got)
	}
}

func TestReadExactlyKeepsExtraBytes(t *testing.T) {
	_, r, peer := pair(t)
	write(t, peer, "hello world")
	if got := mustRead(t, r, 5, within(wait)); got != "hello" {
		t.Fatalf("got %q", got)
	}
	if got := mustRead(t, r, 6, within(wait)); got != " world" {
		t.Fatalf("got %q", got)
	}
	if got := mustRead(t, r, 0, within(wait)); got != "" {
		t.Fatalf("got %q", got)
	}
}

func TestReadLineStripsTerminators(t *testing.T) {
	_, r, peer := pair(t)
	write(t, peer, "one\ntwo\r\nthr")
	if got := mustLine(t, r, within(wait)); got != "one" {
		t.Fatalf("got %q", got)
	}
	if got := mustLine(t, r, within(wait)); got != "two" {
		t.Fatalf("got %q", got)
	}
	later(10*time.Millisecond, peer, "ee\n\n")
	if got := mustLine(t, r, within(wait)); got != "three" {
		t.Fatalf("got %q", got)
	}
	if got := mustLine(t, r, within(wait)); got != "" {
		t.Fatalf("got %q", got)
	}
}

func TestLineAndExactShareOneBuffer(t *testing.T) {
	_, r, peer := pair(t)
	write(t, peer, "LEN 4\nabcdNEXT\n")
	if got := mustLine(t, r, within(wait)); got != "LEN 4" {
		t.Fatalf("got %q", got)
	}
	if got := mustRead(t, r, 4, within(wait)); got != "abcd" {
		t.Fatalf("got %q", got)
	}
	if got := mustLine(t, r, within(wait)); got != "NEXT" {
		t.Fatalf("got %q", got)
	}
}

func TestReadLineRejectsLongLines(t *testing.T) {
	_, r, peer := pair(t)
	write(t, peer, "abcd\nabcde\n")
	if got, err := r.ReadLine(within(wait), 4); err != nil || got != "abcd" {
		t.Fatalf("got %q, %v", got, err)
	}
	if _, err := r.ReadLine(within(wait), 4); !errors.Is(err, ErrLineTooLong) {
		t.Fatalf("err = %v", err)
	}
}

func TestReadLineRejectsUnterminatedFlood(t *testing.T) {
	_, r, peer := pair(t)
	write(t, peer, string(bytes.Repeat([]byte("x"), 50)))
	if _, err := r.ReadLine(within(wait), 10); !errors.Is(err, ErrLineTooLong) {
		t.Fatalf("err = %v", err)
	}
}

func TestStalledPeerIsADeadlineError(t *testing.T) {
	_, r, _ := pair(t)
	start := time.Now()
	if _, err := r.ReadExactly(4, within(40*time.Millisecond)); !errors.Is(err, ErrDeadline) {
		t.Fatalf("err = %v", err)
	}
	if time.Since(start) < 30*time.Millisecond {
		t.Fatalf("returned after only %v", time.Since(start))
	}
	if _, err := r.ReadLine(within(20*time.Millisecond), 100); !errors.Is(err, ErrDeadline) {
		t.Fatalf("err = %v", err)
	}
}

func TestNoBytesAreLostAfterATimeout(t *testing.T) {
	_, r, peer := pair(t)
	write(t, peer, "ab")
	if _, err := r.ReadExactly(4, within(30*time.Millisecond)); !errors.Is(err, ErrDeadline) {
		t.Fatalf("err = %v", err)
	}
	write(t, peer, "cdef")
	if got := mustRead(t, r, 4, within(wait)); got != "abcd" {
		t.Fatalf("got %q", got)
	}
	if got := mustRead(t, r, 2, within(wait)); got != "ef" {
		t.Fatalf("got %q", got)
	}
}

func TestExpiredDeadlineFailsUnlessDataIsBuffered(t *testing.T) {
	_, r, peer := pair(t)
	if _, err := r.ReadExactly(1, expired()); !errors.Is(err, ErrDeadline) {
		t.Fatalf("err = %v", err)
	}
	write(t, peer, "hello\n")
	if got := mustRead(t, r, 1, within(wait)); got != "h" {
		t.Fatalf("got %q", got)
	}
	if got := mustRead(t, r, 2, expired()); got != "el" {
		t.Fatalf("got %q", got)
	}
	if got := mustLine(t, r, expired()); got != "lo" {
		t.Fatalf("got %q", got)
	}
}

func TestDeadlineIsSharedAcrossOperations(t *testing.T) {
	_, r, peer := pair(t)
	d := within(60 * time.Millisecond)
	later(40*time.Millisecond, peer, "abcd")
	later(80*time.Millisecond, peer, "line\n")
	if got := mustRead(t, r, 4, d); got != "abcd" {
		t.Fatalf("got %q", got)
	}
	// 40 ms into a 60 ms budget: the second wait must not get a fresh 60 ms
	if _, err := r.ReadLine(d, 100); !errors.Is(err, ErrDeadline) {
		t.Fatalf("err = %v", err)
	}
}

func TestEOFMidMessageReportsPartialBytes(t *testing.T) {
	_, r, peer := pair(t)
	write(t, peer, "abc")
	peer.Close()
	_, err := r.ReadExactly(5, within(wait))
	wantClosed(t, err, "abc")
	if errors.Is(err, ErrDeadline) || errors.Is(err, ErrReset) {
		t.Fatalf("a close must not look like a timeout or reset: %v", err)
	}
}

func TestEOFMidLineReportsPartialLine(t *testing.T) {
	_, r, peer := pair(t)
	write(t, peer, "par")
	peer.Close()
	_, err := r.ReadLine(within(wait), 100)
	wantClosed(t, err, "par")
}

func TestEOFBetweenMessagesHasEmptyPartial(t *testing.T) {
	_, r, peer := pair(t)
	write(t, peer, "abc")
	peer.Close()
	if got := mustRead(t, r, 3, within(wait)); got != "abc" {
		t.Fatalf("got %q", got)
	}
	_, err := r.ReadExactly(1, within(wait))
	wantClosed(t, err, "")
	_, err = r.ReadLine(within(wait), 100)
	wantClosed(t, err, "")
}

func TestCloseWakesAWaitingReader(t *testing.T) {
	_, r, peer := pair(t)
	time.AfterFunc(20*time.Millisecond, func() {
		peer.Write([]byte("xy"))
		peer.Close()
	})
	_, err := r.ReadExactly(4, within(wait))
	wantClosed(t, err, "xy")
}

func TestResetIsDistinctFromTimeoutAndClose(t *testing.T) {
	_, r, peer := pair(t)
	reset(peer)
	_, err := r.ReadExactly(5, within(wait))
	if !errors.Is(err, ErrReset) {
		t.Fatalf("err = %v", err)
	}
	var ce *ClosedError
	if errors.As(err, &ce) || errors.Is(err, ErrDeadline) {
		t.Fatalf("a reset must not look like a close or timeout: %v", err)
	}
	if _, err := r.ReadLine(within(wait), 100); !errors.Is(err, ErrReset) {
		t.Fatalf("second read: %v", err)
	}
}

func TestWriteAllDeliversEveryByte(t *testing.T) {
	client, _, peer := pair(t)
	if err := WriteAll(client, []byte("hello "), within(wait)); err != nil {
		t.Fatal(err)
	}
	if err := WriteAll(client, []byte("world"), within(wait)); err != nil {
		t.Fatal(err)
	}
	client.(*net.TCPConn).CloseWrite()
	peer.SetReadDeadline(time.Now().Add(wait))
	got, err := io.ReadAll(peer)
	if err != nil || string(got) != "hello world" {
		t.Fatalf("got %q, %v", got, err)
	}
}

func TestWriteAllTimesOutWhenPeerStopsReading(t *testing.T) {
	client, _, _ := pair(t)
	err := WriteAll(client, make([]byte, 64<<20), within(50*time.Millisecond))
	if !errors.Is(err, ErrDeadline) {
		t.Fatalf("err = %v", err)
	}
}

func TestWriteAllWithExpiredDeadline(t *testing.T) {
	client, _, _ := pair(t)
	if err := WriteAll(client, []byte("x"), expired()); !errors.Is(err, ErrDeadline) {
		t.Fatalf("err = %v", err)
	}
}

func TestConnectSucceeds(t *testing.T) {
	l := listen(t)
	conn, err := Connect(l.Addr().String(), within(wait))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { conn.Close() })
	peer := accept(t, l)
	write(t, peer, "hi")
	if got := mustRead(t, NewReader(conn), 2, within(wait)); got != "hi" {
		t.Fatalf("got %q", got)
	}
}

func TestConnectWithExpiredDeadlineDoesNotDial(t *testing.T) {
	l := listen(t)
	if _, err := Connect(l.Addr().String(), expired()); !errors.Is(err, ErrDeadline) {
		t.Fatalf("err = %v", err)
	}
	l.(*net.TCPListener).SetDeadline(time.Now().Add(50 * time.Millisecond))
	if c, err := l.Accept(); err == nil {
		c.Close()
		t.Fatal("the server saw a connection")
	}
}

func TestConnectPassesRefusalThrough(t *testing.T) {
	l := listen(t)
	addr := l.Addr().String()
	l.Close()
	_, err := Connect(addr, within(wait))
	if !errors.Is(err, syscall.ECONNREFUSED) || errors.Is(err, ErrDeadline) {
		t.Fatalf("err = %v", err)
	}
}

// startRequest runs Request in a goroutine and returns the server-side connection.
func startRequest(t *testing.T, payload string, d Deadline) (net.Conn, chan requestResult) {
	t.Helper()
	l := listen(t)
	out := make(chan requestResult, 1)
	go func() {
		line, err := Request(l.Addr().String(), []byte(payload), d)
		out <- requestResult{line, err}
	}()
	return accept(t, l), out
}

type requestResult struct {
	line string
	err  error
}

func result(t *testing.T, out chan requestResult) requestResult {
	t.Helper()
	select {
	case r := <-out:
		return r
	case <-time.After(wait):
		t.Fatal("Request did not return")
		return requestResult{}
	}
}

func readRequest(t *testing.T, peer net.Conn, n int) string {
	t.Helper()
	buf := make([]byte, n)
	peer.SetReadDeadline(time.Now().Add(wait))
	if _, err := io.ReadFull(peer, buf); err != nil {
		t.Fatal(err)
	}
	return string(buf)
}

func waitForEOF(t *testing.T, peer net.Conn) {
	t.Helper()
	peer.SetReadDeadline(time.Now().Add(wait))
	if _, err := io.Copy(io.Discard, peer); err != nil {
		t.Fatalf("the client did not close its socket: %v", err)
	}
}

func TestRequestReturnsTheReplyLine(t *testing.T) {
	peer, out := startRequest(t, "PING\n", within(wait))
	if got := readRequest(t, peer, 5); got != "PING\n" {
		t.Fatalf("server saw %q", got)
	}
	write(t, peer, "PONG\r\n")
	if r := result(t, out); r.err != nil || r.line != "PONG" {
		t.Fatalf("got %q, %v", r.line, r.err)
	}
	waitForEOF(t, peer)
}

func TestRequestSharesOneBudget(t *testing.T) {
	peer, out := startRequest(t, "PING\n", within(60*time.Millisecond))
	later(40*time.Millisecond, peer, "PO")
	later(80*time.Millisecond, peer, "NG\n")
	if r := result(t, out); !errors.Is(r.err, ErrDeadline) {
		t.Fatalf("err = %v", r.err)
	}
	waitForEOF(t, peer)
}

func TestRequestWithRoomyBudgetAcceptsSlowReply(t *testing.T) {
	peer, out := startRequest(t, "PING\n", within(wait))
	later(20*time.Millisecond, peer, "PO")
	later(40*time.Millisecond, peer, "NG\n")
	if r := result(t, out); r.err != nil || r.line != "PONG" {
		t.Fatalf("got %q, %v", r.line, r.err)
	}
}

func TestRequestReportsEarlyCloseAndResetDistinctly(t *testing.T) {
	peer, out := startRequest(t, "PING\n", within(wait))
	readRequest(t, peer, 5) // closing with unread data would send RST instead of FIN
	write(t, peer, "PO")
	peer.Close()
	wantClosed(t, result(t, out).err, "PO")

	peer, out = startRequest(t, "PING\n", within(wait))
	readRequest(t, peer, 5) // the client has finished connecting once it writes
	reset(peer)
	if r := result(t, out); !errors.Is(r.err, ErrReset) {
		t.Fatalf("err = %v", r.err)
	}
}
