package lesson

import (
	"errors"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func setup() (*Cache, *time.Time) {
	now := time.Unix(1000, 0)
	return NewCache(2, 10*time.Second, func() time.Time { return now }), &now
}

func TestBasic(t *testing.T) {
	c, _ := setup()
	c.Set("a", 1)
	if v, ok := c.Get("a"); !ok || v != 1 {
		t.Fatalf("get a: %v %v", v, ok)
	}
	if _, ok := c.Get("x"); ok {
		t.Fatal("miss expected")
	}
	if !c.Has("a") || !c.Delete("a") || c.Delete("a") {
		t.Fatal("has/delete misbehaved")
	}
}

func TestTTLAndHitsDoNotExtendIt(t *testing.T) {
	c, now := setup()
	c.Set("a", 1)
	*now = now.Add(9 * time.Second)
	if _, ok := c.Get("a"); !ok {
		t.Fatal("should be live at 9s")
	}
	*now = now.Add(1 * time.Second)
	if _, ok := c.Get("a"); ok {
		t.Fatal("should be expired at 10s")
	}
	if c.Size() != 0 {
		t.Fatalf("size %d", c.Size())
	}
}

func TestPerEntryTTL(t *testing.T) {
	c, now := setup()
	c.SetTTL("short", 1, time.Second)
	c.SetTTL("long", 2, time.Hour)
	*now = now.Add(5 * time.Second)
	if c.Has("short") || !c.Has("long") {
		t.Fatal("per-entry ttl ignored")
	}
}

func TestEvictsLeastRecentlyUsed(t *testing.T) {
	c, _ := setup()
	c.Set("a", 1)
	c.Set("b", 2)
	c.Get("a")
	c.Set("c", 3)
	if c.Has("b") || !c.Has("a") || !c.Has("c") {
		t.Fatal("wrong eviction")
	}
}

func TestHasDoesNotChangeRecency(t *testing.T) {
	c, _ := setup()
	c.Set("a", 1)
	c.Set("b", 2)
	c.Has("a")
	c.Set("c", 3)
	if c.Has("a") {
		t.Fatal("a should have been evicted")
	}
}

func TestExpiredDroppedBeforeLiveEvicted(t *testing.T) {
	c, now := setup()
	c.SetTTL("old", 1, time.Second)
	c.Set("live", 2)
	*now = now.Add(2 * time.Second)
	c.Set("new", 3)
	if !c.Has("live") || c.Size() != 2 {
		t.Fatal("live entry was evicted although an expired one existed")
	}
}

func TestOverwriteRefreshesTTLAndDoesNotEvict(t *testing.T) {
	c, now := setup()
	c.Set("a", 1)
	c.Set("b", 2)
	*now = now.Add(8 * time.Second)
	c.Set("a", 10)
	if c.Size() != 2 {
		t.Fatalf("size %d", c.Size())
	}
	*now = now.Add(4 * time.Second)
	if v, ok := c.Get("a"); !ok || v != 10 {
		t.Fatal("a should still be live")
	}
	if _, ok := c.Get("b"); ok {
		t.Fatal("b should have expired")
	}
}

func TestSequentialCallsRunAgain(t *testing.T) {
	var g Group
	calls := 0
	fn := func() (any, error) { calls++; return calls, nil }
	a, _ := g.Do("k", fn)
	b, _ := g.Do("k", fn)
	if a != 1 || b != 2 {
		t.Fatalf("a=%v b=%v", a, b)
	}
}

// waitForWaiters gives goroutines time to reach the in-flight call.
func waitForWaiters() { time.Sleep(30 * time.Millisecond) }

func TestConcurrentCallsShareOneExecution(t *testing.T) {
	var g Group
	var calls int32
	started, release := make(chan struct{}), make(chan struct{})
	var wg sync.WaitGroup
	results := make([]any, 5)

	wg.Add(1)
	go func() {
		defer wg.Done()
		results[0], _ = g.Do("k", func() (any, error) {
			atomic.AddInt32(&calls, 1)
			close(started)
			<-release
			return "value", nil
		})
	}()
	<-started
	for i := 1; i < 5; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			results[i], _ = g.Do("k", func() (any, error) {
				atomic.AddInt32(&calls, 100)
				return "other", nil
			})
		}()
	}
	waitForWaiters()
	close(release)
	wg.Wait()
	if calls != 1 {
		t.Fatalf("calls=%d", calls)
	}
	for _, r := range results {
		if r != "value" {
			t.Fatalf("results=%v", results)
		}
	}
}

func TestErrorsReachEveryWaiter(t *testing.T) {
	var g Group
	boom := errors.New("boom")
	started, release := make(chan struct{}), make(chan struct{})
	var wg sync.WaitGroup
	errs := make([]error, 4)

	wg.Add(1)
	go func() {
		defer wg.Done()
		_, errs[0] = g.Do("k", func() (any, error) {
			close(started)
			<-release
			return nil, boom
		})
	}()
	<-started
	for i := 1; i < 4; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, errs[i] = g.Do("k", func() (any, error) { return "nope", nil })
		}()
	}
	waitForWaiters()
	close(release)
	wg.Wait()
	for _, err := range errs {
		if !errors.Is(err, boom) {
			t.Fatalf("errs=%v", errs)
		}
	}
	if v, err := g.Do("k", func() (any, error) { return "recovered", nil }); err != nil || v != "recovered" {
		t.Fatalf("v=%v err=%v", v, err)
	}
}

func TestDifferentKeysDoNotBlockEachOther(t *testing.T) {
	var g Group
	started, release := make(chan struct{}), make(chan struct{})
	done := make(chan struct{})
	go func() {
		g.Do("slow", func() (any, error) {
			close(started)
			<-release
			return nil, nil
		})
		close(done)
	}()
	<-started
	fast := make(chan any, 1)
	go func() {
		v, _ := g.Do("fast", func() (any, error) { return "done", nil })
		fast <- v
	}()
	select {
	case v := <-fast:
		if v != "done" {
			t.Fatalf("v=%v", v)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("a slow key blocked an unrelated key")
	}
	close(release)
	<-done
}
