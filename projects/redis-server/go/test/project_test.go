package redisserver

import (
	"context"
	"errors"
	"fmt"
	"math/rand"
	"net"
	"reflect"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func cmd(args ...string) string {
	var b strings.Builder
	fmt.Fprintf(&b, "*%d\r\n", len(args))
	for _, a := range args {
		fmt.Fprintf(&b, "$%d\r\n%s\r\n", len(a), a)
	}
	return b.String()
}

type clock struct{ t atomic.Int64 }

func newClock() *clock {
	c := &clock{}
	c.t.Store(1_000_000)
	return c
}
func (c *clock) Now() int64       { return c.t.Load() }
func (c *clock) Advance(ms int64) { c.t.Add(ms) }
func strs(xs ...string) []string  { return xs }
func push(p *RespParser, s string) [][]string {
	out, err := p.Push([]byte(s))
	if err != nil {
		panic(err)
	}
	return out
}

// ------------------------------------------------------------------ parser

func TestParserArraysOfBulkStrings(t *testing.T) {
	defer guard(t)
	var p RespParser
	got := push(&p, cmd("SET", "k", "v")+cmd("GET", "k"))
	want := [][]string{{"SET", "k", "v"}, {"GET", "k"}}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("got %q, want %q", got, want)
	}
}

func TestParserInlineCommands(t *testing.T) {
	defer guard(t)
	var p RespParser
	got := push(&p, "PING\r\nSET  a   1\r\n")
	want := [][]string{{"PING"}, {"SET", "a", "1"}}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("got %q, want %q", got, want)
	}
}

func TestParserInputSplitAtEveryByteBoundary(t *testing.T) {
	defer guard(t)
	data := cmd("SET", "key", "va\r\nlue") + "PING\r\n" + cmd("ECHO", "héllo")
	var p RespParser
	var out [][]string
	for i := 0; i < len(data); i++ {
		out = append(out, push(&p, data[i:i+1])...)
	}
	want := [][]string{{"SET", "key", "va\r\nlue"}, {"PING"}, {"ECHO", "héllo"}}
	if !reflect.DeepEqual(out, want) {
		t.Errorf("got %q, want %q", out, want)
	}
}

func TestParserInputSplitAtRandomBoundaries(t *testing.T) {
	defer guard(t)
	var sb strings.Builder
	var want [][]string
	for i := 0; i < 40; i++ {
		v := strings.Repeat("x", i*7)
		sb.WriteString(cmd("SET", fmt.Sprintf("k%d", i), v) + "PING\r\n")
		want = append(want, []string{"SET", fmt.Sprintf("k%d", i), v}, []string{"PING"})
	}
	data := sb.String()
	rng := rand.New(rand.NewSource(1234))
	for round := 0; round < 20; round++ {
		var p RespParser
		var out [][]string
		for pos := 0; pos < len(data); {
			step := 1 + rng.Intn(50)
			end := min(pos+step, len(data))
			out = append(out, push(&p, data[pos:end])...)
			pos = end
		}
		if !reflect.DeepEqual(out, want) {
			t.Fatalf("round %d: got %d commands, want %d", round, len(out), len(want))
		}
	}
}

func TestParserBulkLengthsCountBytesAndPayloadsMayContainCRLF(t *testing.T) {
	defer guard(t)
	var p RespParser
	got := push(&p, "*2\r\n$4\r\nECHO\r\n$8\r\n€\r\nabc\r\n")
	if want := [][]string{{"ECHO", "€\r\nabc"}}; !reflect.DeepEqual(got, want) {
		t.Errorf("got %q", got)
	}
}

func TestParserIgnoresEmptyArraysAndBlankLinesWaitsForIncompleteCommands(t *testing.T) {
	defer guard(t)
	var p RespParser
	if got := push(&p, "*0\r\n\r\n"); len(got) != 0 {
		t.Errorf("empty: %q", got)
	}
	if got := push(&p, "*2\r\n$4\r\nECHO\r\n$5\r\nhel"); len(got) != 0 {
		t.Errorf("incomplete: %q", got)
	}
	if got, want := push(&p, "lo\r\n"), [][]string{{"ECHO", "hello"}}; !reflect.DeepEqual(got, want) {
		t.Errorf("completed: %q", got)
	}
}

func TestParserMalformedInputIsAProtocolError(t *testing.T) {
	defer guard(t)
	for _, bad := range []string{"*x\r\n", "*1\r\n:5\r\n", "*1\r\n$abc\r\n", "*1\r\n$-5\r\n", "*99999999999\r\n", "*1\r\n$999999999999\r\n"} {
		var p RespParser
		_, err := p.Push([]byte(bad))
		var pe *ProtocolError
		if !errors.As(err, &pe) || !strings.HasPrefix(err.Error(), "Protocol error") {
			t.Errorf("%q: error = %v, want *ProtocolError", bad, err)
		}
	}
}

func TestParserOversizedInlineLineIsAProtocolError(t *testing.T) {
	defer guard(t)
	var p RespParser
	_, err := p.Push([]byte(strings.Repeat("x", 64*1024+1)))
	var pe *ProtocolError
	if !errors.As(err, &pe) {
		t.Errorf("error = %v", err)
	}
}

// ------------------------------------------------------------------ encoders

func TestEncoders(t *testing.T) {
	defer guard(t)
	checks := []struct{ got, want string }{
		{Simple("OK"), "+OK\r\n"},
		{Error("ERR boom"), "-ERR boom\r\n"},
		{Integer(-3), ":-3\r\n"},
		{Bulk("héllo"), "$6\r\nhéllo\r\n"},
		{Bulk(""), "$0\r\n\r\n"},
		{NilBulk, "$-1\r\n"},
		{BulkOrNil("x", false), "$-1\r\n"},
		{BulkOrNil("x", true), "$1\r\nx\r\n"},
		{Array([]string{Bulk("a"), Integer(1), NilBulk}), "*3\r\n$1\r\na\r\n:1\r\n$-1\r\n"},
		{Array(nil), "*0\r\n"},
	}
	for _, c := range checks {
		if c.got != c.want {
			t.Errorf("got %q, want %q", c.got, c.want)
		}
	}
}

// ------------------------------------------------------------------ commands

func store(now func() int64) func(args ...string) string {
	s := NewStore(now)
	return func(args ...string) string { return s.Execute(args) }
}

func eq(t *testing.T, got, want string) {
	t.Helper()
	if got != want {
		t.Errorf("got %q, want %q", got, want)
	}
}

func prefix(t *testing.T, got, want string) {
	t.Helper()
	if !strings.HasPrefix(got, want) {
		t.Errorf("got %q, want prefix %q", got, want)
	}
}

func TestPingEchoCaseInsensitiveUnknownArity(t *testing.T) {
	defer guard(t)
	run := store(nil)
	eq(t, run("PING"), "+PONG\r\n")
	eq(t, run("ping", "hi"), "$2\r\nhi\r\n")
	eq(t, run("echo", "x"), "$1\r\nx\r\n")
	eq(t, run("FOO", "a"), "-ERR unknown command 'FOO'\r\n")
	eq(t, run("get"), "-ERR wrong number of arguments for 'get' command\r\n")
	eq(t, run("GET", "a", "b"), "-ERR wrong number of arguments for 'get' command\r\n")
	eq(t, run("constructor"), "-ERR unknown command 'constructor'\r\n")
}

func TestSetGetDelExists(t *testing.T) {
	defer guard(t)
	run := store(nil)
	eq(t, run("SET", "a", "1"), "+OK\r\n")
	eq(t, run("GET", "a"), "$1\r\n1\r\n")
	eq(t, run("GET", "missing"), "$-1\r\n")
	eq(t, run("EXISTS", "a", "a", "zz"), ":2\r\n")
	eq(t, run("DEL", "a", "zz"), ":1\r\n")
	eq(t, run("GET", "a"), "$-1\r\n")
	eq(t, run("SET", "e", ""), "+OK\r\n")
	eq(t, run("GET", "e"), "$0\r\n\r\n")
}

func TestSetOptionsNXXXAndSyntaxErrors(t *testing.T) {
	defer guard(t)
	run := store(nil)
	eq(t, run("SET", "k", "1", "NX"), "+OK\r\n")
	eq(t, run("SET", "k", "2", "NX"), "$-1\r\n")
	eq(t, run("GET", "k"), "$1\r\n1\r\n")
	eq(t, run("SET", "new", "1", "XX"), "$-1\r\n")
	eq(t, run("SET", "k", "3", "xx"), "+OK\r\n")
	eq(t, run("GET", "k"), "$1\r\n3\r\n")
	prefix(t, run("SET", "k", "1", "NX", "XX"), "-ERR syntax error")
	prefix(t, run("SET", "k", "1", "BOGUS"), "-ERR syntax error")
	prefix(t, run("SET", "k", "1", "EX", "0"), "-ERR")
	prefix(t, run("SET", "k", "1", "EX", "abc"), "-ERR")
}

func TestExpiryEXPXTTLPTTLPersistExpireAndLazyDeletion(t *testing.T) {
	defer guard(t)
	c := newClock()
	run := store(c.Now)
	run("SET", "a", "1", "EX", "10")
	run("SET", "b", "1", "PX", "1500")
	run("SET", "c", "1")
	eq(t, run("TTL", "a"), ":10\r\n")
	eq(t, run("PTTL", "b"), ":1500\r\n")
	eq(t, run("TTL", "c"), ":-1\r\n")
	eq(t, run("TTL", "nope"), ":-2\r\n")
	eq(t, run("PTTL", "nope"), ":-2\r\n")
	c.Advance(4000)
	eq(t, run("TTL", "a"), ":6\r\n")
	eq(t, run("EXPIRE", "c", "5"), ":1\r\n")
	eq(t, run("EXPIRE", "nope", "5"), ":0\r\n")
	eq(t, run("PERSIST", "c"), ":1\r\n")
	eq(t, run("PERSIST", "c"), ":0\r\n")
	eq(t, run("TTL", "c"), ":-1\r\n")
	c.Advance(6000)
	eq(t, run("GET", "a"), "$-1\r\n")
	eq(t, run("EXISTS", "b"), ":0\r\n")
	eq(t, run("TYPE", "a"), "+none\r\n")
	eq(t, run("DBSIZE"), ":1\r\n")
}

func TestTTLRoundsToTheNearestSecond(t *testing.T) {
	defer guard(t)
	c := newClock()
	run := store(c.Now)
	run("SET", "a", "1", "PX", "1400")
	run("SET", "b", "1", "PX", "1500")
	eq(t, run("TTL", "a"), ":1\r\n")
	eq(t, run("TTL", "b"), ":2\r\n")
}

func TestSetClearsAPreviousTTLExpireZeroOrNegativeDeletes(t *testing.T) {
	defer guard(t)
	c := newClock()
	run := store(c.Now)
	run("SET", "a", "1", "EX", "5")
	run("SET", "a", "2")
	eq(t, run("TTL", "a"), ":-1\r\n")
	eq(t, run("PEXPIRE", "a", "-1"), ":1\r\n")
	eq(t, run("EXISTS", "a"), ":0\r\n")
}

func TestIncrDecrIncrbyAndIntegerErrors(t *testing.T) {
	defer guard(t)
	run := store(nil)
	eq(t, run("INCR", "n"), ":1\r\n")
	eq(t, run("INCRBY", "n", "10"), ":11\r\n")
	eq(t, run("DECR", "n"), ":10\r\n")
	eq(t, run("GET", "n"), "$2\r\n10\r\n")
	run("SET", "s", "abc")
	eq(t, run("INCR", "s"), "-ERR value is not an integer or out of range\r\n")
	eq(t, run("INCRBY", "n", "x"), "-ERR value is not an integer or out of range\r\n")
	// Redis integers are signed 64-bit. (The JavaScript suite uses 2**53 - 1 here.)
	run("SET", "big", "9223372036854775807")
	prefix(t, run("INCR", "big"), "-ERR")
	run("SET", "small", "-9223372036854775808")
	prefix(t, run("DECR", "small"), "-ERR")
	eq(t, run("INCRBY", "n", "9007199254740993"), ":9007199254741003\r\n")
}

func TestAppendStrlenMgetMset(t *testing.T) {
	defer guard(t)
	run := store(nil)
	eq(t, run("APPEND", "k", "héllo"), ":6\r\n")
	eq(t, run("APPEND", "k", "!"), ":7\r\n")
	eq(t, run("STRLEN", "k"), ":7\r\n")
	eq(t, run("STRLEN", "none"), ":0\r\n")
	eq(t, run("MSET", "a", "1", "b", "2"), "+OK\r\n")
	eq(t, run("MGET", "a", "zz", "b"), "*3\r\n$1\r\n1\r\n$-1\r\n$1\r\n2\r\n")
	prefix(t, run("MSET", "a"), "-ERR")
}

func TestKeysGlobPatternsTypeFlushall(t *testing.T) {
	defer guard(t)
	run := store(nil)
	run("MSET", "user:1", "a", "user:2", "b", "order:1", "c", "a.b", "d")
	eq(t, run("KEYS", "user:*"), "*2\r\n$6\r\nuser:1\r\n$6\r\nuser:2\r\n")
	eq(t, run("KEYS", "user:?"), "*2\r\n$6\r\nuser:1\r\n$6\r\nuser:2\r\n")
	eq(t, run("KEYS", "a.b"), "*1\r\n$3\r\na.b\r\n")
	eq(t, run("KEYS", "aXb"), "*0\r\n")
	eq(t, run("KEYS", "*:[12]"), "*3\r\n$6\r\nuser:1\r\n$6\r\nuser:2\r\n$7\r\norder:1\r\n")
	eq(t, run("TYPE", "user:1"), "+string\r\n")
	eq(t, run("FLUSHALL"), "+OK\r\n")
	eq(t, run("DBSIZE"), ":0\r\n")
}

func TestLists(t *testing.T) {
	defer guard(t)
	run := store(nil)
	eq(t, run("RPUSH", "l", "a", "b", "c"), ":3\r\n")
	eq(t, run("LPUSH", "l", "z", "y"), ":5\r\n") // y z a b c
	eq(t, run("LRANGE", "l", "0", "-1"), "*5\r\n$1\r\ny\r\n$1\r\nz\r\n$1\r\na\r\n$1\r\nb\r\n$1\r\nc\r\n")
	eq(t, run("LRANGE", "l", "1", "2"), "*2\r\n$1\r\nz\r\n$1\r\na\r\n")
	eq(t, run("LRANGE", "l", "-2", "-1"), "*2\r\n$1\r\nb\r\n$1\r\nc\r\n")
	eq(t, run("LRANGE", "l", "3", "100"), "*2\r\n$1\r\nb\r\n$1\r\nc\r\n")
	eq(t, run("LRANGE", "l", "10", "20"), "*0\r\n")
	eq(t, run("LRANGE", "nope", "0", "-1"), "*0\r\n")
	eq(t, run("LLEN", "l"), ":5\r\n")
	eq(t, run("LPOP", "l"), "$1\r\ny\r\n")
	eq(t, run("RPOP", "l"), "$1\r\nc\r\n")
	eq(t, run("TYPE", "l"), "+list\r\n")
	run("LPOP", "l")
	run("LPOP", "l")
	run("LPOP", "l")
	eq(t, run("LPOP", "l"), "$-1\r\n")
	eq(t, run("EXISTS", "l"), ":0\r\n") // empty lists are deleted
}

func TestHashes(t *testing.T) {
	defer guard(t)
	run := store(nil)
	eq(t, run("HSET", "h", "a", "1", "b", "2"), ":2\r\n")
	eq(t, run("HSET", "h", "a", "9", "c", "3"), ":1\r\n")
	eq(t, run("HGET", "h", "a"), "$1\r\n9\r\n")
	eq(t, run("HGET", "h", "zz"), "$-1\r\n")
	eq(t, run("HLEN", "h"), ":3\r\n")
	eq(t, run("HGETALL", "h"), "*6\r\n$1\r\na\r\n$1\r\n9\r\n$1\r\nb\r\n$1\r\n2\r\n$1\r\nc\r\n$1\r\n3\r\n")
	eq(t, run("HDEL", "h", "a", "zz"), ":1\r\n")
	eq(t, run("TYPE", "h"), "+hash\r\n")
	run("HDEL", "h", "b", "c")
	eq(t, run("EXISTS", "h"), ":0\r\n")
	eq(t, run("HGETALL", "h"), "*0\r\n")
	prefix(t, run("HSET", "h", "a"), "-ERR wrong number")
}

func TestWrongTypeErrors(t *testing.T) {
	defer guard(t)
	run := store(nil)
	run("RPUSH", "l", "x")
	run("HSET", "h", "a", "1")
	run("SET", "s", "1")
	wrong := "-WRONGTYPE Operation against a key holding the wrong kind of value\r\n"
	eq(t, run("GET", "l"), wrong)
	eq(t, run("GET", "h"), wrong)
	eq(t, run("LPUSH", "s", "x"), wrong)
	eq(t, run("HGET", "l", "a"), wrong)
	eq(t, run("INCR", "h"), wrong)
	eq(t, run("LLEN", "h"), wrong)
	eq(t, run("SET", "l", "overwrites"), "+OK\r\n") // SET replaces any type
}

func TestTTLSurvivesPushesButNotSetExpiredListsVanish(t *testing.T) {
	defer guard(t)
	c := newClock()
	run := store(c.Now)
	run("RPUSH", "l", "a")
	run("EXPIRE", "l", "10")
	run("RPUSH", "l", "b")
	eq(t, run("TTL", "l"), ":10\r\n")
	c.Advance(10_000)
	eq(t, run("LLEN", "l"), ":0\r\n")
	eq(t, run("TYPE", "l"), "+none\r\n")
}

func TestConcurrentIncrFromManyGoroutinesIsConsistent(t *testing.T) {
	defer guard(t)
	s := NewStore(nil)
	var wg sync.WaitGroup
	for g := 0; g < 8; g++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for i := 0; i < 500; i++ {
				s.Execute([]string{"INCR", "n"})
			}
		}()
	}
	wg.Wait()
	eq(t, s.Execute([]string{"GET", "n"}), "$4\r\n4000\r\n")
}

// ------------------------------------------------------------------ server

type env struct {
	t       *testing.T
	addr    string
	crashed chan any
}

// startServer runs Serve on 127.0.0.1:0. It is stopped and awaited in t.Cleanup.
func startServer(t *testing.T, now func() int64) *env {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	crashed := make(chan any, 1)
	go func() {
		defer close(done)
		defer func() {
			if r := recover(); r != nil {
				crashed <- r
			}
		}()
		_ = Serve(ctx, ln, now)
	}()
	t.Cleanup(func() {
		cancel()
		ln.Close()
		select {
		case <-done:
		case <-time.After(3 * time.Second):
			t.Error("Serve did not return after the context was cancelled")
		}
	})
	return &env{t, ln.Addr().String(), crashed}
}

type client struct {
	e    *env
	conn net.Conn
	data []byte
}

func (e *env) client() *client {
	e.t.Helper()
	conn, err := net.DialTimeout("tcp", e.addr, 2*time.Second)
	if err != nil {
		e.t.Fatal(err)
	}
	e.t.Cleanup(func() { conn.Close() })
	return &client{e: e, conn: conn}
}

func (c *client) send(s string) {
	c.e.t.Helper()
	_ = c.conn.SetWriteDeadline(time.Now().Add(3 * time.Second))
	if _, err := c.conn.Write([]byte(s)); err != nil {
		c.e.t.Fatalf("write: %v", err)
	}
}

// readUntil reads until cond(data) holds, the peer closes, or the timeout passes.
// It returns whether the peer closed. A panic in Serve fails the test at once.
func (c *client) readUntil(cond func(string) bool, timeout time.Duration) (closed bool) {
	c.e.t.Helper()
	deadline := time.Now().Add(timeout)
	buf := make([]byte, 64*1024)
	for !cond(string(c.data)) && time.Now().Before(deadline) {
		select {
		case r := <-c.e.crashed:
			c.e.t.Fatalf("Serve panicked: %v", r)
		default:
		}
		_ = c.conn.SetReadDeadline(time.Now().Add(20 * time.Millisecond))
		n, err := c.conn.Read(buf)
		c.data = append(c.data, buf[:n]...)
		if err != nil {
			var ne net.Error
			if errors.As(err, &ne) && ne.Timeout() {
				continue
			}
			return true
		}
	}
	return false
}

func (c *client) expect(want string, timeout time.Duration) {
	c.e.t.Helper()
	c.readUntil(func(d string) bool { return len(d) >= len(want) }, timeout)
	if string(c.data) != want {
		c.e.t.Errorf("got %q, want %q", c.data, want)
	}
}

func TestServerRoundTripWithARESPClient(t *testing.T) {
	defer guard(t)
	c := startServer(t, nil).client()
	c.send(cmd("SET", "greeting", "hello") + cmd("GET", "greeting"))
	c.expect("+OK\r\n$5\r\nhello\r\n", 2*time.Second)
}

func TestServerPipelinedCommandsAnsweredInOrderEvenSplitAcrossPackets(t *testing.T) {
	defer guard(t)
	c := startServer(t, nil).client()
	c.conn.(*net.TCPConn).SetNoDelay(true)
	data := cmd("INCR", "n") + "INCR n\r\n" + cmd("INCR", "n") + cmd("GET", "n")
	for i := 0; i < len(data); i += 5 {
		c.send(data[i:min(i+5, len(data))])
		time.Sleep(2 * time.Millisecond)
	}
	c.expect(":1\r\n:2\r\n:3\r\n$1\r\n3\r\n", 2*time.Second)
}

func TestServerManyPipelinedCommandsInOneWrite(t *testing.T) {
	defer guard(t)
	c := startServer(t, nil).client()
	var in, want strings.Builder
	for i := 1; i <= 500; i++ {
		in.WriteString(cmd("INCR", "counter"))
		want.WriteString(":" + strconv.Itoa(i) + "\r\n")
	}
	c.send(in.String())
	c.expect(want.String(), 5*time.Second)
}

func TestServerByteAtATimeOverTheSocket(t *testing.T) {
	defer guard(t)
	c := startServer(t, nil).client()
	c.conn.(*net.TCPConn).SetNoDelay(true)
	data := cmd("SET", "k", "va\r\nlue") + cmd("GET", "k")
	for i := 0; i < len(data); i++ {
		c.send(data[i : i+1])
	}
	c.expect("+OK\r\n$7\r\nva\r\nlue\r\n", 2*time.Second)
}

func TestServerConnectionsShareOneKeyspace(t *testing.T) {
	defer guard(t)
	e := startServer(t, nil)
	a, b := e.client(), e.client()
	a.send(cmd("SET", "shared", "42"))
	a.expect("+OK\r\n", 2*time.Second)
	b.send(cmd("GET", "shared"))
	b.expect("$2\r\n42\r\n", 2*time.Second)
}

func TestServerExpiryUsesTheInjectedClock(t *testing.T) {
	defer guard(t)
	clk := newClock()
	k := startServer(t, clk.Now).client()
	k.send(cmd("SET", "a", "1", "EX", "5") + cmd("TTL", "a"))
	k.expect("+OK\r\n:5\r\n", 2*time.Second)
	clk.Advance(6000)
	k.send(cmd("GET", "a"))
	k.expect("+OK\r\n:5\r\n$-1\r\n", 2*time.Second)
}

func TestServerQuitRepliesOKAndClosesCommandsAfterItAreIgnored(t *testing.T) {
	defer guard(t)
	e := startServer(t, nil)
	c := e.client()
	c.send(cmd("QUIT") + cmd("SET", "x", "1"))
	if !c.readUntil(func(string) bool { return false }, 2*time.Second) {
		t.Error("connection was not closed")
	}
	eq(t, string(c.data), "+OK\r\n")
	d := e.client()
	d.send(cmd("EXISTS", "x"))
	d.expect(":0\r\n", 2*time.Second)
}

func TestServerProtocolErrorsGetAnErrorReplyAndTheConnectionIsClosed(t *testing.T) {
	defer guard(t)
	c := startServer(t, nil).client()
	c.send("*1\r\n:oops\r\n")
	if !c.readUntil(func(string) bool { return false }, 2*time.Second) {
		t.Error("connection was not closed")
	}
	prefix(t, string(c.data), "-ERR Protocol error")
}

func TestServerALargeValueSurvivesChunkedDelivery(t *testing.T) {
	defer guard(t)
	c := startServer(t, nil).client()
	c.send(cmd("SET", "big", strings.Repeat("x", 300_000)) + cmd("STRLEN", "big"))
	c.expect("+OK\r\n:300000\r\n", 5*time.Second)
}

func TestServerADroppedClientDoesNotDisturbTheOthers(t *testing.T) {
	defer guard(t)
	e := startServer(t, nil)
	a := e.client()
	a.send("*2\r\n$3\r\nGET\r\n$5\r\nhel") // incomplete, then gone
	a.conn.Close()
	b := e.client()
	b.send(cmd("PING"))
	b.expect("+PONG\r\n", 2*time.Second)
}

func TestServerStopsAndClosesConnectionsWhenContextIsCancelled(t *testing.T) {
	defer guard(t)
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	result := make(chan any, 1)
	go func() {
		defer func() { result <- recover() }()
		_ = Serve(ctx, ln, nil)
	}()
	t.Cleanup(func() { cancel(); ln.Close() })
	conn, err := net.DialTimeout("tcp", ln.Addr().String(), time.Second)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	_, _ = conn.Write([]byte(cmd("PING")))
	_ = conn.SetReadDeadline(time.Now().Add(time.Second))
	buf := make([]byte, 16)
	if n, err := conn.Read(buf); err != nil || string(buf[:n]) != "+PONG\r\n" {
		t.Fatalf("read = %q, %v", buf[:n], err)
	}
	cancel()
	select {
	case r := <-result:
		if r != nil {
			t.Fatalf("Serve panicked: %v", r)
		}
	case <-time.After(3 * time.Second):
		t.Fatal("Serve did not return after cancel")
	}
	_ = conn.SetReadDeadline(time.Now().Add(time.Second))
	if _, err := conn.Read(buf); err == nil {
		t.Error("expected the open connection to be closed")
	}
}
