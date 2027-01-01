package lesson

import (
	"bytes"
	"encoding/binary"
	"errors"
	"io"
	"net"
	"reflect"
	"sync"
	"testing"
	"time"
)

func wireOf(payloads ...[]byte) []byte {
	var out []byte
	for _, p := range payloads {
		var h [4]byte
		binary.BigEndian.PutUint32(h[:], uint32(len(p)))
		out = append(out, h[:]...)
		out = append(out, p...)
	}
	return out
}

func equalFrames(t *testing.T, got, want [][]byte) {
	t.Helper()
	if len(got) != len(want) {
		t.Fatalf("got %d frames %q, want %d %q", len(got), got, len(want), want)
	}
	for i := range want {
		if !bytes.Equal(got[i], want[i]) {
			t.Fatalf("frame %d = %q, want %q", i, got[i], want[i])
		}
	}
}

func TestDefaultLimit(t *testing.T) {
	if DefaultMaxFrameSize != 1048576 {
		t.Fatalf("DefaultMaxFrameSize = %d", DefaultMaxFrameSize)
	}
}

func TestEncodeFrame(t *testing.T) {
	got, err := EncodeFrame([]byte("hi"), 0)
	if err != nil || !bytes.Equal(got, []byte{0, 0, 0, 2, 'h', 'i'}) {
		t.Fatalf("got %v, %v", got, err)
	}
	got, _ = EncodeFrame(nil, 0)
	if !bytes.Equal(got, []byte{0, 0, 0, 0}) {
		t.Fatalf("empty frame = %v", got)
	}
	got, _ = EncodeFrame(make([]byte, 300), 1000)
	if len(got) != 304 || !bytes.Equal(got[:4], []byte{0, 0, 1, 44}) {
		t.Fatalf("300-byte frame header = %v, len %d", got[:4], len(got))
	}
}

func TestEncodeFrameCopiesThePayload(t *testing.T) {
	p := []byte("abc")
	out, _ := EncodeFrame(p, 0)
	p[0] = 'X'
	if string(out[4:]) != "abc" {
		t.Fatalf("output shares memory with the input: %q", out[4:])
	}
}

func TestEncodeFrameLimit(t *testing.T) {
	if _, err := EncodeFrame(make([]byte, 8), 8); err != nil {
		t.Fatalf("exactly max must be allowed: %v", err)
	}
	if _, err := EncodeFrame(make([]byte, 9), 8); !errors.Is(err, ErrFrameTooLarge) {
		t.Fatalf("got %v, want ErrFrameTooLarge", err)
	}
	if _, err := EncodeFrame(make([]byte, DefaultMaxFrameSize+1), 0); !errors.Is(err, ErrFrameTooLarge) {
		t.Fatalf("max 0 must mean the default: %v", err)
	}
}

func TestDecoderOneFrame(t *testing.T) {
	d := NewDecoder(0)
	frames, err := d.Push(wireOf([]byte("one")))
	if err != nil {
		t.Fatal(err)
	}
	equalFrames(t, frames, [][]byte{[]byte("one")})
	if d.Pending() != 0 {
		t.Fatalf("pending = %d", d.Pending())
	}
}

func TestDecoderSeveralFramesInOneChunk(t *testing.T) {
	d := NewDecoder(0)
	want := [][]byte{[]byte("a"), {}, []byte("ccc")}
	frames, err := d.Push(wireOf(want...))
	if err != nil {
		t.Fatal(err)
	}
	equalFrames(t, frames, want)
}

func TestDecoderPartialChunks(t *testing.T) {
	d := NewDecoder(0)
	wire := wireOf([]byte("hello"))
	for _, step := range []struct {
		part    []byte
		pending int
		frames  int
	}{{wire[:2], 2, 0}, {wire[2:6], 6, 0}, {wire[6:], 0, 1}} {
		frames, err := d.Push(step.part)
		if err != nil || len(frames) != step.frames || d.Pending() != step.pending {
			t.Fatalf("frames=%d pending=%d err=%v; want frames=%d pending=%d", len(frames), d.Pending(), err, step.frames, step.pending)
		}
	}
}

func TestDecoderEverySplitPoint(t *testing.T) {
	payloads := [][]byte{[]byte("alpha"), {}, bytes.Repeat([]byte{7}, 40), []byte("z")}
	wire := wireOf(payloads...)
	for cut := 0; cut <= len(wire); cut++ {
		d := NewDecoder(0)
		first, err := d.Push(wire[:cut])
		if err != nil {
			t.Fatal(err)
		}
		second, err := d.Push(wire[cut:])
		if err != nil {
			t.Fatal(err)
		}
		equalFrames(t, append(first, second...), payloads)
		if err := d.Close(); err != nil {
			t.Fatalf("split at %d: Close = %v", cut, err)
		}
	}
}

func TestDecoderOneByteAtATime(t *testing.T) {
	payloads := [][]byte{[]byte("one"), []byte("two"), {}, []byte("three")}
	d := NewDecoder(0)
	var got [][]byte
	for _, b := range wireOf(payloads...) {
		frames, err := d.Push([]byte{b})
		if err != nil {
			t.Fatal(err)
		}
		got = append(got, frames...)
	}
	equalFrames(t, got, payloads)
}

func TestDecoderChunkEndsInsideNextHeader(t *testing.T) {
	d := NewDecoder(0)
	wire := wireOf([]byte("ab"), []byte("cd"))
	frames, _ := d.Push(wire[:8])
	equalFrames(t, frames, [][]byte{[]byte("ab")})
	if d.Pending() != 2 {
		t.Fatalf("pending = %d, want 2", d.Pending())
	}
	frames, _ = d.Push(wire[8:])
	equalFrames(t, frames, [][]byte{[]byte("cd")})
}

func TestDecoderFramesDoNotAliasInput(t *testing.T) {
	d := NewDecoder(0)
	chunk := wireOf([]byte("stable"))
	frames, _ := d.Push(chunk)
	for i := range chunk {
		chunk[i] = 0
	}
	equalFrames(t, frames, [][]byte{[]byte("stable")})
}

func TestDecoderFramesDoNotAliasEachOther(t *testing.T) {
	d := NewDecoder(0)
	frames, _ := d.Push(wireOf([]byte("aa"), []byte("bb")))
	frames[0] = append(frames[0], 'X')
	if string(frames[1]) != "bb" {
		t.Fatalf("appending to one frame changed the next: %q", frames[1])
	}
}

func TestDecoderOversizedHeader(t *testing.T) {
	d := NewDecoder(16)
	if _, err := d.Push([]byte{0, 0, 0}); err != nil {
		t.Fatalf("incomplete header must not fail: %v", err)
	}
	if _, err := d.Push([]byte{17}); !errors.Is(err, ErrFrameTooLarge) {
		t.Fatalf("got %v, want ErrFrameTooLarge", err)
	}
}

func TestDecoderExactlyMax(t *testing.T) {
	d := NewDecoder(16)
	p := bytes.Repeat([]byte{1}, 16)
	frames, err := d.Push(wireOf(p))
	if err != nil {
		t.Fatal(err)
	}
	equalFrames(t, frames, [][]byte{p})
}

func TestDecoderHugeLength(t *testing.T) {
	d := NewDecoder(0)
	if _, err := d.Push([]byte{0xff, 0xff, 0xff, 0xff}); !errors.Is(err, ErrFrameTooLarge) {
		t.Fatalf("got %v", err)
	}
}

func TestDecoderReturnsFramesBeforeTheBadHeader(t *testing.T) {
	d := NewDecoder(16)
	frames, err := d.Push(append(wireOf([]byte("ok")), 0, 0, 1, 0))
	if !errors.Is(err, ErrFrameTooLarge) {
		t.Fatalf("got %v", err)
	}
	equalFrames(t, frames, [][]byte{[]byte("ok")})
}

func TestDecoderStaysFailed(t *testing.T) {
	d := NewDecoder(4)
	d.Push([]byte{0, 0, 0, 5})
	if _, err := d.Push(wireOf([]byte("ok"))); !errors.Is(err, ErrFrameTooLarge) {
		t.Fatalf("Push after failure = %v", err)
	}
	if err := d.Close(); !errors.Is(err, ErrFrameTooLarge) {
		t.Fatalf("Close after failure = %v", err)
	}
}

func TestDecoderClose(t *testing.T) {
	d := NewDecoder(0)
	d.Push(wireOf([]byte("done")))
	if err := d.Close(); err != nil {
		t.Fatalf("Close on a boundary = %v", err)
	}
	e := NewDecoder(0)
	e.Push(wireOf([]byte("cut"))[:5])
	if err := e.Close(); !errors.Is(err, ErrTruncated) {
		t.Fatalf("Close inside a frame = %v", err)
	}
	h := NewDecoder(0)
	h.Push([]byte{0, 0})
	if err := h.Close(); !errors.Is(err, ErrTruncated) {
		t.Fatalf("Close inside a header = %v", err)
	}
}

// ---- real TCP ----

func startEcho(t *testing.T, max int) *EchoServer {
	t.Helper()
	s, err := StartEchoServer("127.0.0.1:0", max)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { s.Close() })
	return s
}

func rawConn(t *testing.T, s *EchoServer) net.Conn {
	t.Helper()
	c, err := net.DialTimeout("tcp", s.Addr(), 3*time.Second)
	if err != nil {
		t.Fatal(err)
	}
	c.SetDeadline(time.Now().Add(3 * time.Second))
	t.Cleanup(func() { c.Close() })
	return c
}

// readUpTo reads n bytes, or fewer if the peer closes first.
func readUpTo(c net.Conn, n int) []byte {
	buf := make([]byte, n)
	got, _ := io.ReadFull(c, buf)
	return buf[:got]
}

func TestServerListensOnAnOSChosenPort(t *testing.T) {
	s := startEcho(t, 0)
	_, port, err := net.SplitHostPort(s.Addr())
	if err != nil || port == "0" || port == "" {
		t.Fatalf("Addr() = %q", s.Addr())
	}
}

func TestSendFramesRoundTrip(t *testing.T) {
	s := startEcho(t, 0)
	payloads := [][]byte{[]byte("first"), {}, bytes.Repeat([]byte{9}, 100_000), []byte("last")}
	got, err := SendFrames(s.Addr(), payloads, 0, 3*time.Second)
	if err != nil {
		t.Fatal(err)
	}
	equalFrames(t, got, payloads)
}

func TestSendFramesNothingToSend(t *testing.T) {
	s := startEcho(t, 0)
	got, err := SendFrames(s.Addr(), nil, 0, time.Second)
	if err != nil || len(got) != 0 {
		t.Fatalf("got %v, %v", got, err)
	}
}

func TestSendFramesRejectsOversizedPayloadLocally(t *testing.T) {
	s := startEcho(t, 0)
	_, err := SendFrames(s.Addr(), [][]byte{[]byte("too long")}, 4, time.Second)
	if !errors.Is(err, ErrFrameTooLarge) {
		t.Fatalf("got %v", err)
	}
}

func TestServerReassemblesByteAtATime(t *testing.T) {
	s := startEcho(t, 0)
	c := rawConn(t, s)
	wire := wireOf([]byte("dribble"))
	for _, b := range wire {
		if _, err := c.Write([]byte{b}); err != nil {
			t.Fatal(err)
		}
		time.Sleep(time.Millisecond)
	}
	if got := readUpTo(c, len(wire)); !bytes.Equal(got, wire) {
		t.Fatalf("echo = %q, want %q", got, wire)
	}
}

func TestServerHandlesCoalescedAndSplitWrites(t *testing.T) {
	s := startEcho(t, 0)
	c := rawConn(t, s)
	a, b, cc := wireOf([]byte("aa")), wireOf([]byte("bbbb")), wireOf([]byte("c"))
	wire := append(append(append([]byte{}, a...), b...), cc...)
	c.Write(wire[:len(a)+len(b)])
	time.Sleep(10 * time.Millisecond)
	c.Write(wire[len(a)+len(b) : len(wire)-1])
	time.Sleep(10 * time.Millisecond)
	c.Write(wire[len(wire)-1:])
	if got := readUpTo(c, len(wire)); !bytes.Equal(got, wire) {
		t.Fatalf("echo = %q, want %q", got, wire)
	}
}

func TestServerServesManyConnections(t *testing.T) {
	s := startEcho(t, 0)
	var wg sync.WaitGroup
	errs := make(chan error, 5)
	for i := 0; i < 5; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			p := [][]byte{[]byte{'c', byte('0' + i)}, []byte("again")}
			got, err := SendFrames(s.Addr(), p, 0, 3*time.Second)
			if err == nil && !reflect.DeepEqual(got, p) {
				err = errors.New("wrong echo")
			}
			errs <- err
		}(i)
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		if err != nil {
			t.Fatal(err)
		}
	}
}

func TestServerClosesConnectionOnOversizedFrame(t *testing.T) {
	s := startEcho(t, 8)
	c := rawConn(t, s)
	c.Write(append(wireOf([]byte("ok")), 0, 0, 0, 9))
	if got := readUpTo(c, 1000); !bytes.Equal(got, wireOf([]byte("ok"))) {
		t.Fatalf("got %q: frames before the bad header are echoed, then the connection closes", got)
	}
	got, err := SendFrames(s.Addr(), [][]byte{[]byte("hi")}, 8, 3*time.Second)
	if err != nil {
		t.Fatalf("server must keep serving: %v", err)
	}
	equalFrames(t, got, [][]byte{[]byte("hi")})
}

func TestSendFramesFailsWhenServerDrops(t *testing.T) {
	s := startEcho(t, 8)
	_, err := SendFrames(s.Addr(), [][]byte{[]byte("this frame is over the server limit")}, 64, 3*time.Second)
	if err == nil {
		t.Fatal("expected an error")
	}
}

func TestCloseStopsServerAndDropsConnections(t *testing.T) {
	s, err := StartEchoServer("127.0.0.1:0", 0)
	if err != nil {
		t.Fatal(err)
	}
	addr := s.Addr()
	c, err := net.DialTimeout("tcp", addr, 3*time.Second)
	if err != nil {
		t.Fatal(err)
	}
	defer c.Close()
	c.SetDeadline(time.Now().Add(3 * time.Second))
	c.Write(wireOf([]byte("x")))
	if got := readUpTo(c, 5); !bytes.Equal(got, wireOf([]byte("x"))) {
		t.Fatalf("echo = %q", got)
	}
	s.Close()
	if n, err := c.Read(make([]byte, 1)); n != 0 || err == nil {
		t.Fatalf("connection should be closed, read %d, %v", n, err)
	}
	if _, err := SendFrames(addr, [][]byte{[]byte("x")}, 0, time.Second); err == nil {
		t.Fatal("server should not accept after Close")
	}
}
