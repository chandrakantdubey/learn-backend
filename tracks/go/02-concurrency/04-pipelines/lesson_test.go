package lesson

import (
	"context"
	"runtime"
	"slices"
	"sync/atomic"
	"testing"
	"time"
)

func settle(t *testing.T, baseline int) {
	t.Helper()
	deadline := time.Now().Add(2 * time.Second)
	for runtime.NumGoroutine() > baseline && time.Now().Before(deadline) {
		time.Sleep(5 * time.Millisecond)
	}
	if n := runtime.NumGoroutine(); n > baseline {
		t.Fatalf("goroutine leak: %d running, expected at most %d", n, baseline)
	}
}

func TestPipelineProducesEveryResult(t *testing.T) {
	base := runtime.NumGoroutine()
	ctx := context.Background()
	items := make([]int, 100)
	for i := range items {
		items[i] = i
	}
	got := Collect(ctx, ParallelMap(ctx, Generate(ctx, items), 4, func(x int) int { return x * 2 }))
	slices.Sort(got)
	for i, v := range got {
		if v != i*2 {
			t.Fatalf("got[%d]=%d", i, v)
		}
	}
	if len(got) != 100 {
		t.Fatalf("len=%d", len(got))
	}
	settle(t, base)
}

func TestWorkersRunInParallel(t *testing.T) {
	var running, peak atomic.Int32
	ctx := context.Background()
	f := func(x int) int {
		n := running.Add(1)
		for {
			p := peak.Load()
			if n <= p || peak.CompareAndSwap(p, n) {
				break
			}
		}
		time.Sleep(3 * time.Millisecond)
		running.Add(-1)
		return x
	}
	Collect(ctx, ParallelMap(ctx, Generate(ctx, make([]int, 24)), 3, f))
	if peak.Load() != 3 {
		t.Fatalf("peak=%d, want 3", peak.Load())
	}
}

func TestEmptyInputAndZeroWorkers(t *testing.T) {
	ctx := context.Background()
	if got := Collect(ctx, ParallelMap(ctx, Generate(ctx, []int{}), 2, func(x int) int { return x })); got == nil || len(got) != 0 {
		t.Fatalf("got %#v", got)
	}
	if got := Collect(ctx, ParallelMap(ctx, Generate(ctx, []int{1, 2}), 0, func(x int) int { return x })); len(got) != 2 {
		t.Fatalf("workers < 1 must still run one worker: %v", got)
	}
}

func TestCancellationStopsEveryStage(t *testing.T) {
	base := runtime.NumGoroutine()
	ctx, cancel := context.WithCancel(context.Background())
	items := make([]int, 10000)
	out := ParallelMap(ctx, Generate(ctx, items), 4, func(x int) int { return x })
	<-out
	<-out
	cancel() // the consumer stops reading: every stage is blocked on a send
	settle(t, base)
}

func TestCollectStopsOnCancel(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	never := make(chan int)
	done := make(chan []int)
	go func() { done <- Collect(ctx, never) }()
	cancel()
	select {
	case got := <-done:
		if got == nil {
			t.Fatal("Collect must return a non-nil slice")
		}
	case <-time.After(2 * time.Second):
		t.Fatal("Collect ignored cancellation")
	}
}
