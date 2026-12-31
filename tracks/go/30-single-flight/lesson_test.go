package lesson

import (
	"errors"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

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
