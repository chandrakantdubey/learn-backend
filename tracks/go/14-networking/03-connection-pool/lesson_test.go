package lesson

import (
	"context"
	"errors"
	"io"
	"net"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

type fakeConn struct{ id int }

type fakeTimer struct {
	d       time.Duration
	f       func()
	stopped bool
}

type harness struct {
	t    *testing.T
	pool *Pool[*fakeConn]

	mu        sync.Mutex
	now       time.Time
	created   []*fakeConn
	destroyed []*fakeConn
	timers    []*fakeTimer
}

func newHarness(t *testing.T, tweak func(h *harness, cfg *Config[*fakeConn])) *harness {
	t.Helper()
	h := &harness{t: t, now: time.Unix(1000, 0)}
	cfg := Config[*fakeConn]{
		Create: func() (*fakeConn, error) {
			h.mu.Lock()
			defer h.mu.Unlock()
			c := &fakeConn{id: len(h.created) + 1}
			h.created = append(h.created, c)
			return c, nil
		},
		Destroy: func(c *fakeConn) {
			h.mu.Lock()
			h.destroyed = append(h.destroyed, c)
			h.mu.Unlock()
		},
		Max:            2,
		AcquireTimeout: 500 * time.Millisecond,
		IdleTimeout:    time.Second,
		Now: func() time.Time {
			h.mu.Lock()
			defer h.mu.Unlock()
			return h.now
		},
		AfterFunc: func(d time.Duration, f func()) func() {
			h.mu.Lock()
			defer h.mu.Unlock()
			timer := &fakeTimer{d: d, f: f}
			h.timers = append(h.timers, timer)
			return func() {
				h.mu.Lock()
				timer.stopped = true
				h.mu.Unlock()
			}
		},
	}
	if tweak != nil {
		tweak(h, &cfg)
	}
	h.pool = NewPool(cfg)
	return h
}

func (h *harness) advance(d time.Duration) {
	h.mu.Lock()
	h.now = h.now.Add(d)
	h.mu.Unlock()
}

func (h *harness) fireTimers() {
	h.mu.Lock()
	var due []*fakeTimer
	for _, timer := range h.timers {
		if !timer.stopped {
			due = append(due, timer)
		}
	}
	h.mu.Unlock()
	for _, timer := range due {
		timer.f()
	}
}

func (h *harness) createdCount() int {
	h.mu.Lock()
	defer h.mu.Unlock()
	return len(h.created)
}

func (h *harness) destroyedList() []*fakeConn {
	h.mu.Lock()
	defer h.mu.Unlock()
	return append([]*fakeConn(nil), h.destroyed...)
}

func (h *harness) acquire() *fakeConn {
	h.t.Helper()
	c, err := h.pool.Acquire(context.Background())
	if err != nil {
		h.t.Fatalf("Acquire: %v", err)
	}
	return c
}

func (h *harness) release(c *fakeConn, err error) {
	h.t.Helper()
	if e := h.pool.Release(c, err); e != nil {
		h.t.Fatalf("Release: %v", e)
	}
}

type acquireResult struct {
	c   *fakeConn
	err error
}

func (h *harness) acquireAsync() <-chan acquireResult {
	ch := make(chan acquireResult, 1)
	go func() {
		c, err := h.pool.Acquire(context.Background())
		ch <- acquireResult{c, err}
	}()
	return ch
}

// eventually polls a condition. It is used to wait for goroutines to reach a known state.
func eventually(t *testing.T, what string, cond func() bool) {
	t.Helper()
	deadline := time.Now().Add(5 * time.Second)
	for !cond() {
		if time.Now().After(deadline) {
			t.Fatalf("timed out waiting for: %s", what)
		}
		time.Sleep(time.Millisecond)
	}
}

func (h *harness) waitFor(ch <-chan acquireResult) acquireResult {
	h.t.Helper()
	select {
	case r := <-ch:
		return r
	case <-time.After(5 * time.Second):
		h.t.Fatal("acquire did not finish")
		return acquireResult{}
	}
}

func pending(ch <-chan acquireResult) bool {
	select {
	case <-ch:
		return false
	default:
		return true
	}
}

func (h *harness) queue(n int) {
	h.t.Helper()
	eventually(h.t, "waiters to queue", func() bool { return h.pool.Stats().Waiting == n })
}

func TestCreatesLazilyAndReusesReleasedConnection(t *testing.T) {
	h := newHarness(t, nil)
	if h.createdCount() != 0 {
		t.Fatal("NewPool must not create connections")
	}
	a := h.acquire()
	h.release(a, nil)
	if b := h.acquire(); b != a || h.createdCount() != 1 {
		t.Fatalf("got %v, created %d", b, h.createdCount())
	}
}

func TestMostRecentlyReleasedIsLentFirst(t *testing.T) {
	h := newHarness(t, nil)
	a, b := h.acquire(), h.acquire()
	h.release(a, nil)
	h.release(b, nil)
	if got := h.acquire(); got != b {
		t.Fatalf("first: %v, want %v", got, b)
	}
	if got := h.acquire(); got != a {
		t.Fatalf("second: %v, want %v", got, a)
	}
}

func TestNeverExceedsMaxAndQueuesTheRest(t *testing.T) {
	h := newHarness(t, nil)
	h.acquire()
	h.acquire()
	third := h.acquireAsync()
	h.queue(1)
	if !pending(third) || h.createdCount() != 2 {
		t.Fatalf("pending=%v created=%d", pending(third), h.createdCount())
	}
	if got := h.pool.Stats(); got != (Stats{Size: 2, Idle: 0, InUse: 2, Waiting: 1}) {
		t.Fatalf("stats %+v", got)
	}
}

func TestReleaseHandsConnectionToOldestWaiter(t *testing.T) {
	h := newHarness(t, func(_ *harness, c *Config[*fakeConn]) { c.Max = 1 })
	a := h.acquire()
	first := h.acquireAsync()
	h.queue(1)
	second := h.acquireAsync()
	h.queue(2)
	h.release(a, nil)
	if r := h.waitFor(first); r.err != nil || r.c != a {
		t.Fatalf("first: %+v", r)
	}
	if !pending(second) {
		t.Fatal("second waiter must keep waiting")
	}
	h.release(a, nil)
	if r := h.waitFor(second); r.err != nil || r.c != a {
		t.Fatalf("second: %+v", r)
	}
	if h.createdCount() != 1 {
		t.Fatalf("created %d", h.createdCount())
	}
}

func TestAcquireTimesOutAndLeavesTheQueue(t *testing.T) {
	h := newHarness(t, func(_ *harness, c *Config[*fakeConn]) { c.Max = 1 })
	a := h.acquire()
	waiting := h.acquireAsync()
	h.queue(1)
	h.mu.Lock()
	last := h.timers[len(h.timers)-1]
	h.mu.Unlock()
	if last.d != 500*time.Millisecond {
		t.Fatalf("timer duration %v", last.d)
	}
	h.fireTimers()
	if r := h.waitFor(waiting); !errors.Is(r.err, ErrTimeout) {
		t.Fatalf("err %v", r.err)
	}
	if h.pool.Stats().Waiting != 0 {
		t.Fatal("timed-out waiter must leave the queue")
	}
	h.release(a, nil)
	if got := h.pool.Stats(); got != (Stats{Size: 1, Idle: 1, InUse: 0, Waiting: 0}) {
		t.Fatalf("timed-out caller must not receive the connection: %+v", got)
	}
}

func TestServedWaiterStopsItsTimer(t *testing.T) {
	h := newHarness(t, func(_ *harness, c *Config[*fakeConn]) { c.Max = 1 })
	a := h.acquire()
	waiting := h.acquireAsync()
	h.queue(1)
	h.release(a, nil)
	h.waitFor(waiting)
	h.mu.Lock()
	defer h.mu.Unlock()
	for i, timer := range h.timers {
		if !timer.stopped {
			t.Fatalf("timer %d was not stopped", i)
		}
	}
}

func TestContextCancellationLeavesTheQueue(t *testing.T) {
	h := newHarness(t, func(_ *harness, c *Config[*fakeConn]) { c.Max = 1 })
	a := h.acquire()
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan error, 1)
	go func() {
		_, err := h.pool.Acquire(ctx)
		done <- err
	}()
	h.queue(1)
	cancel()
	select {
	case err := <-done:
		if !errors.Is(err, context.Canceled) {
			t.Fatalf("err %v", err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("Acquire ignored the context")
	}
	if h.pool.Stats().Waiting != 0 {
		t.Fatal("cancelled waiter must leave the queue")
	}
	h.release(a, nil)
	if h.pool.Stats().Idle != 1 {
		t.Fatal("the connection must become idle")
	}
}

func TestIdleConnectionPastTimeoutIsDestroyedAndReplaced(t *testing.T) {
	h := newHarness(t, nil)
	a := h.acquire()
	h.release(a, nil)
	h.advance(time.Second)
	b := h.acquire()
	if b == a {
		t.Fatal("stale connection was reused")
	}
	if d := h.destroyedList(); len(d) != 1 || d[0] != a {
		t.Fatalf("destroyed %v", d)
	}
	if h.createdCount() != 2 {
		t.Fatalf("created %d", h.createdCount())
	}
}

func TestIdleConnectionJustUnderTimeoutIsReused(t *testing.T) {
	h := newHarness(t, nil)
	a := h.acquire()
	h.release(a, nil)
	h.advance(time.Second - time.Millisecond)
	if b := h.acquire(); b != a || len(h.destroyedList()) != 0 {
		t.Fatalf("got %v destroyed %v", b, h.destroyedList())
	}
}

func TestIdleAgeCountsFromRelease(t *testing.T) {
	h := newHarness(t, nil)
	a := h.acquire()
	h.advance(5 * time.Second)
	h.release(a, nil)
	h.advance(500 * time.Millisecond)
	if b := h.acquire(); b != a {
		t.Fatal("idle time must be measured from the release")
	}
}

func TestEvictIdleDestroysOnlyStaleConnections(t *testing.T) {
	h := newHarness(t, func(_ *harness, c *Config[*fakeConn]) { c.Max = 3 })
	a, b, c := h.acquire(), h.acquire(), h.acquire()
	h.release(a, nil)
	h.advance(600 * time.Millisecond)
	h.release(b, nil)
	h.advance(500 * time.Millisecond) // a idle 1.1s, b idle 0.5s, c lent
	if n := h.pool.EvictIdle(); n != 1 {
		t.Fatalf("evicted %d", n)
	}
	if d := h.destroyedList(); len(d) != 1 || d[0] != a {
		t.Fatalf("destroyed %v", d)
	}
	if got := h.pool.Stats(); got != (Stats{Size: 2, Idle: 1, InUse: 1, Waiting: 0}) {
		t.Fatalf("stats %+v", got)
	}
	if n := h.pool.EvictIdle(); n != 0 {
		t.Fatalf("second eviction removed %d", n)
	}
	h.release(c, nil)
}

func TestReleaseWithErrorDestroysAndFreesTheSlot(t *testing.T) {
	h := newHarness(t, func(_ *harness, c *Config[*fakeConn]) { c.Max = 1 })
	a := h.acquire()
	waiting := h.acquireAsync()
	h.queue(1)
	h.release(a, errors.New("connection reset"))
	r := h.waitFor(waiting)
	if r.err != nil || r.c == a {
		t.Fatalf("waiter got %+v", r)
	}
	if d := h.destroyedList(); len(d) != 1 || d[0] != a || h.createdCount() != 2 {
		t.Fatalf("destroyed %v created %d", d, h.createdCount())
	}
	if got := h.pool.Stats(); got != (Stats{Size: 1, Idle: 0, InUse: 1, Waiting: 0}) {
		t.Fatalf("stats %+v", got)
	}
}

func TestBrokenConnectionIsNeverLentAgain(t *testing.T) {
	h := newHarness(t, nil)
	a := h.acquire()
	h.release(a, errors.New("broken"))
	if b := h.acquire(); b == a {
		t.Fatal("broken connection was reused")
	}
}

func TestSlotIsFreedOnlyAfterDestroyReturns(t *testing.T) {
	gate := make(chan struct{})
	h := newHarness(t, func(_ *harness, c *Config[*fakeConn]) {
		c.Max = 1
		c.Destroy = func(*fakeConn) { <-gate }
	})
	a := h.acquire()
	waiting := h.acquireAsync()
	h.queue(1)
	released := make(chan struct{})
	go func() {
		_ = h.pool.Release(a, errors.New("broken"))
		close(released)
	}()
	time.Sleep(20 * time.Millisecond)
	if h.createdCount() != 1 || !pending(waiting) {
		t.Fatal("no replacement may be created while the old connection is closing")
	}
	close(gate)
	<-released
	if r := h.waitFor(waiting); r.err != nil || r.c.id != 2 {
		t.Fatalf("waiter got %+v", r)
	}
}

func TestValidateRunsOnBorrowAndDropsUnhealthyConnections(t *testing.T) {
	var mu sync.Mutex
	bad := map[*fakeConn]bool{}
	h := newHarness(t, func(_ *harness, c *Config[*fakeConn]) {
		c.Validate = func(x *fakeConn) bool {
			mu.Lock()
			defer mu.Unlock()
			return !bad[x]
		}
	})
	a := h.acquire()
	h.release(a, nil)
	mu.Lock()
	bad[a] = true
	mu.Unlock()
	if b := h.acquire(); b == a {
		t.Fatal("unhealthy connection was lent")
	}
	if d := h.destroyedList(); len(d) != 1 || d[0] != a {
		t.Fatalf("destroyed %v", d)
	}
}

func TestValidateSkipsUnhealthyConnectionsUntilOneIsHealthy(t *testing.T) {
	var mu sync.Mutex
	bad := map[*fakeConn]bool{}
	h := newHarness(t, func(_ *harness, c *Config[*fakeConn]) {
		c.Max = 3
		c.Validate = func(x *fakeConn) bool {
			mu.Lock()
			defer mu.Unlock()
			return !bad[x]
		}
	})
	a, b, c := h.acquire(), h.acquire(), h.acquire()
	h.release(a, nil)
	h.release(b, nil)
	h.release(c, nil)
	mu.Lock()
	bad[b], bad[c] = true, true
	mu.Unlock()
	if got := h.acquire(); got != a {
		t.Fatalf("got %v, want the healthy connection", got)
	}
	if len(h.destroyedList()) != 2 || h.createdCount() != 3 {
		t.Fatalf("destroyed %v created %d", h.destroyedList(), h.createdCount())
	}
}

func TestValidateIsSkippedForNewConnectionsAndHandoffs(t *testing.T) {
	var calls atomic.Int32
	h := newHarness(t, func(_ *harness, c *Config[*fakeConn]) {
		c.Max = 1
		c.Validate = func(*fakeConn) bool { calls.Add(1); return true }
	})
	a := h.acquire()
	waiting := h.acquireAsync()
	h.queue(1)
	h.release(a, nil)
	if r := h.waitFor(waiting); r.c != a {
		t.Fatalf("got %+v", r)
	}
	if calls.Load() != 0 {
		t.Fatalf("Validate called %d times", calls.Load())
	}
}

func TestFailingCreateRejectsThatAcquireAndFreesTheSlot(t *testing.T) {
	var fail atomic.Bool
	fail.Store(true)
	errRefused := errors.New("connection refused")
	h := newHarness(t, func(_ *harness, c *Config[*fakeConn]) {
		c.Max = 1
		c.Create = func() (*fakeConn, error) {
			if fail.Load() {
				return nil, errRefused
			}
			return &fakeConn{id: 99}, nil
		}
	})
	if _, err := h.pool.Acquire(context.Background()); !errors.Is(err, errRefused) {
		t.Fatalf("err %v", err)
	}
	if got := h.pool.Stats(); got != (Stats{}) {
		t.Fatalf("stats %+v", got)
	}
	fail.Store(false)
	if c := h.acquire(); c.id != 99 {
		t.Fatalf("got %+v", c)
	}
}

func TestReleaseOfAConnectionThatIsNotLentFails(t *testing.T) {
	h := newHarness(t, nil)
	a := h.acquire()
	h.release(a, nil)
	if err := h.pool.Release(a, nil); !errors.Is(err, ErrNotCheckedOut) {
		t.Fatalf("double release: %v", err)
	}
	if err := h.pool.Release(&fakeConn{id: 42}, nil); !errors.Is(err, ErrNotCheckedOut) {
		t.Fatalf("stranger: %v", err)
	}
	if h.pool.Stats().Idle != 1 {
		t.Fatal("a rejected release must not change the pool")
	}
}

func TestCloseFailsWaitersAndWaitsForLentConnections(t *testing.T) {
	h := newHarness(t, nil)
	a, b := h.acquire(), h.acquire()
	w1 := h.acquireAsync()
	h.queue(1)
	w2 := h.acquireAsync()
	h.queue(2)
	closed := make(chan struct{})
	go func() {
		_ = h.pool.Close()
		close(closed)
	}()
	for _, w := range []<-chan acquireResult{w1, w2} {
		if r := h.waitFor(w); !errors.Is(r.err, ErrClosed) {
			t.Fatalf("waiter: %+v", r)
		}
	}
	time.Sleep(20 * time.Millisecond)
	select {
	case <-closed:
		t.Fatal("Close returned while connections were still lent")
	default:
	}
	h.release(a, nil)
	time.Sleep(20 * time.Millisecond)
	select {
	case <-closed:
		t.Fatal("Close returned while one connection was still lent")
	default:
	}
	h.release(b, nil)
	select {
	case <-closed:
	case <-time.After(5 * time.Second):
		t.Fatal("Close did not return after the last release")
	}
	if len(h.destroyedList()) != 2 {
		t.Fatalf("destroyed %v", h.destroyedList())
	}
	if _, err := h.pool.Acquire(context.Background()); !errors.Is(err, ErrClosed) {
		t.Fatalf("Acquire after Close: %v", err)
	}
	if got := h.pool.Stats(); got != (Stats{}) {
		t.Fatalf("stats %+v", got)
	}
}

func TestCloseDestroysIdleConnectionsAndCanBeRepeated(t *testing.T) {
	h := newHarness(t, nil)
	a, b := h.acquire(), h.acquire()
	h.release(a, nil)
	h.release(b, nil)
	if err := h.pool.Close(); err != nil {
		t.Fatal(err)
	}
	if len(h.destroyedList()) != 2 {
		t.Fatalf("destroyed %v", h.destroyedList())
	}
	if err := h.pool.Close(); err != nil || len(h.destroyedList()) != 2 {
		t.Fatalf("second Close: %v, destroyed %d", err, len(h.destroyedList()))
	}
}

func TestCloseWaitsForAConnectionThatIsBeingCreated(t *testing.T) {
	gate := make(chan struct{})
	started := make(chan struct{})
	h := newHarness(t, func(_ *harness, c *Config[*fakeConn]) {
		c.Create = func() (*fakeConn, error) {
			close(started)
			<-gate
			return &fakeConn{id: 7}, nil
		}
	})
	acquiring := h.acquireAsync()
	<-started
	closed := make(chan struct{})
	go func() {
		_ = h.pool.Close()
		close(closed)
	}()
	if r := h.waitFor(acquiring); !errors.Is(r.err, ErrClosed) {
		t.Fatalf("acquire: %+v", r)
	}
	select {
	case <-closed:
		t.Fatal("Close returned before the connection was destroyed")
	case <-time.After(20 * time.Millisecond):
	}
	close(gate)
	select {
	case <-closed:
	case <-time.After(5 * time.Second):
		t.Fatal("Close did not finish")
	}
	if d := h.destroyedList(); len(d) != 1 || d[0].id != 7 {
		t.Fatalf("destroyed %v", d)
	}
}

func TestConcurrentUseStaysWithinMax(t *testing.T) {
	h := newHarness(t, func(_ *harness, c *Config[*fakeConn]) {
		c.Max = 3
		c.AcquireTimeout = time.Minute
	})
	var inUse, peak atomic.Int32
	var wg sync.WaitGroup
	for i := 0; i < 40; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			for j := 0; j < 20; j++ {
				c, err := h.pool.Acquire(context.Background())
				if err != nil {
					t.Errorf("Acquire: %v", err)
					return
				}
				n := inUse.Add(1)
				for {
					p := peak.Load()
					if n <= p || peak.CompareAndSwap(p, n) {
						break
					}
				}
				var relErr error
				if (i+j)%7 == 0 {
					relErr = errors.New("broken")
				}
				inUse.Add(-1)
				if err := h.pool.Release(c, relErr); err != nil {
					t.Errorf("Release: %v", err)
				}
			}
		}(i)
	}
	wg.Wait()
	if peak.Load() > 3 {
		t.Fatalf("%d connections in use at once, max is 3", peak.Load())
	}
	if err := h.pool.Close(); err != nil {
		t.Fatal(err)
	}
	if len(h.destroyedList()) != h.createdCount() {
		t.Fatalf("created %d, destroyed %d", h.createdCount(), len(h.destroyedList()))
	}
}

// Real sockets: the pool is generic, so the same code pools TCP connections.
func TestPoolsRealTCPConnectionsAndDropsOneTheServerClosed(t *testing.T) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Skipf("cannot listen on loopback: %v", err)
	}
	var mu sync.Mutex
	var serverConns []net.Conn
	go func() {
		for {
			c, err := ln.Accept()
			if err != nil {
				return
			}
			mu.Lock()
			serverConns = append(serverConns, c)
			mu.Unlock()
			go func() { _, _ = io.Copy(c, c) }() // echo
		}
	}()
	defer func() {
		ln.Close()
		mu.Lock()
		defer mu.Unlock()
		for _, c := range serverConns {
			c.Close()
		}
	}()
	serverCount := func() int {
		mu.Lock()
		defer mu.Unlock()
		return len(serverConns)
	}

	pool := NewPool(Config[net.Conn]{
		Create:  func() (net.Conn, error) { return net.Dial("tcp", ln.Addr().String()) },
		Destroy: func(c net.Conn) { c.Close() },
		// Healthy means: reading does not report end of stream or an error other than a timeout.
		Validate: func(c net.Conn) bool {
			_ = c.SetReadDeadline(time.Now().Add(5 * time.Millisecond))
			defer c.SetReadDeadline(time.Time{})
			_, err := c.Read(make([]byte, 1))
			var ne net.Error
			return errors.As(err, &ne) && ne.Timeout()
		},
		Max: 2,
	})
	defer pool.Close()

	roundTrip := func(c net.Conn, text string) string {
		t.Helper()
		_ = c.SetDeadline(time.Now().Add(5 * time.Second))
		if _, err := c.Write([]byte(text)); err != nil {
			t.Fatal(err)
		}
		buf := make([]byte, len(text))
		if _, err := io.ReadFull(c, buf); err != nil {
			t.Fatal(err)
		}
		return string(buf)
	}

	first, err := pool.Acquire(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if got := roundTrip(first, "ping"); got != "ping" {
		t.Fatalf("echo %q", got)
	}
	_ = pool.Release(first, nil)
	again, err := pool.Acquire(context.Background())
	if err != nil || again != first {
		t.Fatalf("idle socket must be reused: %v", err)
	}
	if got := roundTrip(again, "pong"); got != "pong" || serverCount() != 1 {
		t.Fatalf("echo %q, server saw %d connections", got, serverCount())
	}
	_ = pool.Release(again, nil)

	mu.Lock()
	serverConns[0].Close()
	mu.Unlock()
	_ = first.SetReadDeadline(time.Now().Add(5 * time.Second))
	if _, err := first.Read(make([]byte, 1)); err != io.EOF {
		t.Fatalf("expected end of stream after the server closed, got %v", err)
	}
	_ = first.SetReadDeadline(time.Time{})

	replacement, err := pool.Acquire(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if replacement == first {
		t.Fatal("a connection the server closed was lent again")
	}
	if got := roundTrip(replacement, "hello"); got != "hello" || serverCount() != 2 {
		t.Fatalf("echo %q, server saw %d connections", got, serverCount())
	}
	_ = pool.Release(replacement, nil)
}
