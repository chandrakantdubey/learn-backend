package lesson

import (
	"errors"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func TestRepeatReplaysFirstResult(t *testing.T) {
	e := NewExecutor()
	calls := 0
	fn := func() (any, error) { calls++; return calls, nil }
	a, _ := e.Execute("k1", "body", fn)
	b, _ := e.Execute("k1", "body", fn)
	if a != 1 || b != 1 || calls != 1 {
		t.Fatalf("a=%v b=%v calls=%d", a, b, calls)
	}
}

func TestDifferentKeysRunSeparately(t *testing.T) {
	e := NewExecutor()
	calls := 0
	fn := func() (any, error) { calls++; return calls, nil }
	e.Execute("k1", "body", fn)
	e.Execute("k2", "body", fn)
	if calls != 2 {
		t.Fatalf("calls=%d", calls)
	}
}

func TestSameKeyDifferentBodyConflicts(t *testing.T) {
	e := NewExecutor()
	calls := 0
	fn := func() (any, error) { calls++; return "x", nil }
	e.Execute("k1", "a", fn)
	if _, err := e.Execute("k1", "b", fn); !errors.Is(err, ErrKeyConflict) {
		t.Fatalf("err=%v", err)
	}
	if calls != 1 {
		t.Fatalf("calls=%d", calls)
	}
}

func TestFailuresAreNotStored(t *testing.T) {
	e := NewExecutor()
	boom := errors.New("down")
	if _, err := e.Execute("k1", "body", func() (any, error) { return nil, boom }); !errors.Is(err, boom) {
		t.Fatalf("err=%v", err)
	}
	got, err := e.Execute("k1", "different body", func() (any, error) { return "ok", nil })
	if err != nil || got != "ok" {
		t.Fatalf("got=%v err=%v", got, err)
	}
}

func TestConcurrentDuplicatesRunOnce(t *testing.T) {
	e := NewExecutor()
	var calls int32
	var wg sync.WaitGroup
	results := make([]any, 5)
	for i := range results {
		wg.Add(1)
		go func() {
			defer wg.Done()
			results[i], _ = e.Execute("k", "body", func() (any, error) {
				atomic.AddInt32(&calls, 1)
				time.Sleep(20 * time.Millisecond)
				return "done", nil
			})
		}()
	}
	wg.Wait()
	if calls != 1 {
		t.Fatalf("calls=%d", calls)
	}
	for _, r := range results {
		if r != "done" {
			t.Fatalf("results=%v", results)
		}
	}
}

func TestDifferentKeysDoNotBlockEachOther(t *testing.T) {
	e := NewExecutor()
	release := make(chan struct{})
	started := make(chan struct{})
	go e.Execute("slow", "b", func() (any, error) {
		close(started)
		<-release
		return nil, nil
	})
	<-started
	done := make(chan struct{})
	go func() {
		e.Execute("fast", "b", func() (any, error) { return 1, nil })
		close(done)
	}()
	select {
	case <-done:
	case <-time.After(2 * time.Second):
		t.Fatal("a slow key blocked an unrelated key")
	}
	close(release)
}
