package lesson

import (
	"bytes"
	"errors"
	"io"
	"net"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

const total = 128 * 1024 * 1024

var chunk = bytes.Repeat([]byte{7}, 64*1024)

// waitFor polls a condition. The cap only matters when a test is about to fail.
func waitFor(t *testing.T, what string, cond func() bool) {
	t.Helper()
	for i := 0; i < 1000; i++ {
		if cond() {
			return
		}
		time.Sleep(5 * time.Millisecond)
	}
	t.Fatalf("timed out waiting for %s", what)
}

// settle waits until read() stops changing for 100 ms.
func settle(read func() int64) int64 {
	last, same := int64(-1), 0
	for same < 5 {
		time.Sleep(20 * time.Millisecond)
		v := read()
		if v == last {
			same++
		} else {
			same = 0
		}
		last = v
	}
	return last
}

// upstream starts a server that calls handler for every connection.
func upstream(t *testing.T, handler func(*net.TCPConn)) string {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	var mu sync.Mutex
	var conns []net.Conn
	var wg sync.WaitGroup
	wg.Add(1)
	go func() {
		defer wg.Done()
		for {
			c, err := ln.Accept()
			if err != nil {
				return
			}
			mu.Lock()
			conns = append(conns, c)
			mu.Unlock()
			wg.Add(1)
			go func() {
				defer wg.Done()
				handler(c.(*net.TCPConn))
			}()
		}
	}()
	t.Cleanup(func() {
		ln.Close()
		mu.Lock()
		for _, c := range conns {
			c.Close()
		}
		mu.Unlock()
		wg.Wait()
	})
	return ln.Addr().String()
}

func startProxy(t *testing.T, target string) *Proxy {
	t.Helper()
	p, err := StartProxy("127.0.0.1:0", target)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { p.Close() })
	return p
}

func dial(t *testing.T, p *Proxy) *net.TCPConn {
	t.Helper()
	c, err := net.Dial("tcp", p.Addr())
	if err != nil {
		t.Fatal(err)
	}
	c.SetDeadline(time.Now().Add(20 * time.Second))
	t.Cleanup(func() { c.Close() })
	return c.(*net.TCPConn)
}

func reset(c *net.TCPConn) {
	c.SetLinger(0)
	c.Close()
}

func echoHandler(c *net.TCPConn) {
	defer c.Close()
	io.Copy(c, c)
}

func TestForwardsBothWaysAndCountsEachDirection(t *testing.T) {
	target := upstream(t, func(c *net.TCPConn) {
		defer c.Close()
		buf := make([]byte, 5)
		io.ReadFull(c, buf)
		c.Write(append([]byte("pong:"), buf...))
		io.Copy(io.Discard, c)
	})
	p := startProxy(t, target)
	c := dial(t, p)
	c.Write([]byte("hello"))
	got := make([]byte, 10)
	if _, err := io.ReadFull(c, got); err != nil || string(got) != "pong:hello" {
		t.Fatalf("got %q, %v", got, err)
	}
	// The proxy may count bytes just after writing them, so wait for the counters instead of reading them once.
	waitFor(t, "the byte counters while open", func() bool {
		return p.Stats() == (Stats{Active: 1, Total: 1, BytesUp: 5, BytesDown: 10})
	})
	c.CloseWrite()
	if rest, _ := io.ReadAll(c); len(rest) != 0 {
		t.Fatalf("unexpected extra data %q", rest)
	}
	waitFor(t, "the connection to close", func() bool { return p.Stats().Active == 0 })
	if s := p.Stats(); s != (Stats{Active: 0, Total: 1, BytesUp: 5, BytesDown: 10}) {
		t.Fatalf("final stats: %+v", s)
	}
}

func TestBinaryDataKeepsItsOrder(t *testing.T) {
	p := startProxy(t, upstream(t, echoHandler))
	c := dial(t, p)
	payload := make([]byte, 300_000)
	for i := range payload {
		payload[i] = byte(i*31 + i>>8)
	}
	go func() {
		c.Write(payload)
		c.CloseWrite()
	}()
	got, err := io.ReadAll(c)
	if err != nil || !bytes.Equal(got, payload) {
		t.Fatalf("echo mismatch: %d bytes, err %v", len(got), err)
	}
}

func TestClientHalfCloseReachesUpstreamAndReplyStillFlows(t *testing.T) {
	target := upstream(t, func(c *net.TCPConn) {
		defer c.Close()
		body, _ := io.ReadAll(c) // returns only at the FIN
		c.Write([]byte("got:" + string(rune('0'+len(body)))))
	})
	p := startProxy(t, target)
	c := dial(t, p)
	c.Write([]byte("abc"))
	c.CloseWrite()
	got, err := io.ReadAll(c)
	if err != nil || string(got) != "got:3" {
		t.Fatalf("got %q, %v", got, err)
	}
	waitFor(t, "the connection to close", func() bool { return p.Stats().Active == 0 })
}

func TestUpstreamHalfCloseLeavesClientToUpstreamOpen(t *testing.T) {
	seen := make(chan string, 1)
	target := upstream(t, func(c *net.TCPConn) {
		defer c.Close()
		c.Write([]byte("hi"))
		c.CloseWrite()
		body, _ := io.ReadAll(c)
		seen <- string(body)
	})
	p := startProxy(t, target)
	c := dial(t, p)
	got, err := io.ReadAll(c) // EOF: the upstream sent a FIN
	if err != nil || string(got) != "hi" {
		t.Fatalf("got %q, %v", got, err)
	}
	if _, err := c.Write([]byte("late")); err != nil {
		t.Fatalf("client must still be able to write: %v", err)
	}
	c.Write([]byte(" data"))
	c.CloseWrite()
	select {
	case body := <-seen:
		if body != "late data" {
			t.Fatalf("upstream received %q", body)
		}
	case <-time.After(10 * time.Second):
		t.Fatal("upstream never saw the client's data and FIN")
	}
}

func TestResetFromUpstreamClosesTheClient(t *testing.T) {
	p := startProxy(t, upstream(t, func(c *net.TCPConn) { reset(c) }))
	c := dial(t, p)
	io.Copy(io.Discard, c) // returns on EOF or reset
	waitFor(t, "the connection to be released", func() bool { return p.Stats().Active == 0 })
}

func TestResetFromClientClosesTheUpstreamConnection(t *testing.T) {
	got := make(chan struct{})
	hungUp := make(chan struct{})
	target := upstream(t, func(c *net.TCPConn) {
		defer c.Close()
		one := make([]byte, 1)
		io.ReadFull(c, one)
		close(got)
		io.Copy(io.Discard, c) // returns when the proxy hangs up
		close(hungUp)
	})
	p := startProxy(t, target)
	c := dial(t, p)
	c.Write([]byte("x"))
	<-got
	reset(c)
	select {
	case <-hungUp:
	case <-time.After(10 * time.Second):
		t.Fatal("upstream connection stayed open after the client reset")
	}
	waitFor(t, "the connection to be released", func() bool { return p.Stats().Active == 0 })
}

func TestUnreachableTargetClosesTheClientAndProxyKeepsServing(t *testing.T) {
	probe, _ := net.Listen("tcp", "127.0.0.1:0")
	dead := probe.Addr().String()
	probe.Close()
	p := startProxy(t, dead)
	for i := 0; i < 2; i++ {
		c := dial(t, p)
		io.Copy(io.Discard, c)
	}
	if s := p.Stats(); s.Active != 0 || s.Total != 0 {
		t.Fatalf("stats: %+v", s)
	}
}

func TestConcurrentConnectionsAreIndependent(t *testing.T) {
	p := startProxy(t, upstream(t, echoHandler))
	words := []string{"a", "bb", "ccc"}
	conns := make([]*net.TCPConn, len(words))
	for i, w := range words {
		conns[i] = dial(t, p)
		conns[i].Write([]byte(w))
	}
	for i, w := range words {
		buf := make([]byte, len(w))
		if _, err := io.ReadFull(conns[i], buf); err != nil || string(buf) != w {
			t.Fatalf("conn %d: %q, %v", i, buf, err)
		}
	}
	if a := p.Stats().Active; a != 3 {
		t.Fatalf("active = %d, want 3", a)
	}
	for _, c := range conns {
		c.CloseWrite()
		io.Copy(io.Discard, c)
	}
	waitFor(t, "all connections to close", func() bool { return p.Stats().Active == 0 })
	if s := p.Stats(); s != (Stats{Total: 3, BytesUp: 6, BytesDown: 6}) {
		t.Fatalf("stats: %+v", s)
	}
}

func TestBackpressureClientThatDoesNotReadStallsTheSender(t *testing.T) {
	var sent atomic.Int64
	target := upstream(t, func(c *net.TCPConn) {
		defer c.Close()
		for sent.Load() < total {
			n, err := c.Write(chunk)
			sent.Add(int64(n))
			if err != nil {
				return
			}
		}
		c.CloseWrite()
		io.Copy(io.Discard, c)
	})
	p := startProxy(t, target)
	c := dial(t, p) // does not read yet
	stalled := settle(sent.Load)
	if stalled >= total/2 {
		t.Fatalf("proxy buffered %d bytes instead of applying backpressure", stalled)
	}
	if stalled == 0 {
		t.Fatal("nothing was sent")
	}
	n, err := io.Copy(io.Discard, c)
	if err != nil || n != total {
		t.Fatalf("received %d bytes, err %v, want %d", n, err, total)
	}
	waitFor(t, "the byte counters", func() bool { s := p.Stats(); return s.BytesDown == total && s.BytesUp == 0 })
}

func TestBackpressureUpstreamThatDoesNotReadStallsTheUploader(t *testing.T) {
	release := make(chan struct{})
	received := make(chan int64, 1)
	target := upstream(t, func(c *net.TCPConn) {
		defer c.Close()
		<-release // does not read until released
		n, _ := io.Copy(io.Discard, c)
		received <- n
	})
	p := startProxy(t, target)
	c := dial(t, p)
	var sent atomic.Int64
	go func() {
		for sent.Load() < total {
			n, err := c.Write(chunk)
			sent.Add(int64(n))
			if err != nil {
				return
			}
		}
		c.CloseWrite()
	}()
	stalled := settle(sent.Load)
	if stalled >= total/2 {
		t.Fatalf("proxy buffered %d bytes instead of applying backpressure", stalled)
	}
	close(release)
	select {
	case n := <-received:
		if n != total {
			t.Fatalf("upstream received %d bytes, want %d", n, total)
		}
	case <-time.After(20 * time.Second):
		t.Fatal("upload did not finish after the upstream started reading")
	}
	waitFor(t, "the byte counters", func() bool { return p.Stats().BytesUp == total })
}

func TestCloseStopsAcceptingAbortsConnectionsAndIsIdempotent(t *testing.T) {
	hungUp := make(chan struct{})
	target := upstream(t, func(c *net.TCPConn) {
		defer c.Close()
		c.Write([]byte("hello"))
		io.Copy(io.Discard, c)
		close(hungUp)
	})
	p, err := StartProxy("127.0.0.1:0", target)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { p.Close() })
	c := dial(t, p)
	buf := make([]byte, 5)
	if _, err := io.ReadFull(c, buf); err != nil {
		t.Fatal(err)
	}
	addr := p.Addr()
	if err := p.Close(); err != nil {
		t.Fatalf("Close: %v", err)
	}
	if s := p.Stats(); s.Active != 0 {
		t.Fatalf("active = %d after Close", s.Active)
	}
	if _, err := io.Copy(io.Discard, c); err != nil && !errors.Is(err, net.ErrClosed) {
		// a reset is acceptable; a hang is not (the deadline would fire)
		if ne, ok := err.(net.Error); ok && ne.Timeout() {
			t.Fatal("client connection stayed open after Close")
		}
	}
	select {
	case <-hungUp:
	case <-time.After(10 * time.Second):
		t.Fatal("upstream connection stayed open after Close")
	}
	if _, err := net.DialTimeout("tcp", addr, time.Second); err == nil {
		t.Fatal("proxy still accepts connections after Close")
	}
	if err := p.Close(); err != nil {
		t.Fatalf("second Close: %v", err)
	}
}
