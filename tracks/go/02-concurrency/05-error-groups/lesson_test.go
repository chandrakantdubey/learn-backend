package lesson

import (
	"context"
	"errors"
	"sync/atomic"
	"testing"
	"time"
)

func TestAllSucceed(t *testing.T) {
	g, ctx := WithContext(context.Background())
	var n atomic.Int32
	for i := 0; i < 10; i++ {
		g.Go(func() error { n.Add(1); return nil })
	}
	if err := g.Wait(); err != nil || n.Load() != 10 {
		t.Fatalf("err=%v n=%d", err, n.Load())
	}
	select {
	case <-ctx.Done():
	default:
		t.Fatal("the context must be cancelled after Wait")
	}
}

func TestFirstErrorWinsAndCancelsTheOthers(t *testing.T) {
	g, ctx := WithContext(context.Background())
	first := errors.New("first")
	var cancelled atomic.Int32
	g.Go(func() error { return first })
	for i := 0; i < 5; i++ {
		g.Go(func() error {
			select {
			case <-ctx.Done():
				cancelled.Add(1)
				return errors.New("cancelled")
			case <-time.After(5 * time.Second):
				return nil
			}
		})
	}
	started := time.Now()
	if err := g.Wait(); !errors.Is(err, first) {
		t.Fatalf("err=%v", err)
	}
	if time.Since(started) > 2*time.Second || cancelled.Load() != 5 {
		t.Fatalf("cancelled=%d after %v", cancelled.Load(), time.Since(started))
	}
	if !errors.Is(context.Cause(ctx), first) {
		t.Fatalf("cause=%v", context.Cause(ctx))
	}
}

func TestWaitWaitsForEveryGoroutineEvenAfterAFailure(t *testing.T) {
	g, _ := WithContext(context.Background())
	var finished atomic.Bool
	g.Go(func() error { return errors.New("fast failure") })
	g.Go(func() error { time.Sleep(30 * time.Millisecond); finished.Store(true); return nil })
	g.Wait()
	if !finished.Load() {
		t.Fatal("Wait returned while a goroutine was still running")
	}
}

func TestSetLimitBoundsConcurrency(t *testing.T) {
	g, _ := WithContext(context.Background())
	g.SetLimit(2)
	var running, peak atomic.Int32
	for i := 0; i < 10; i++ {
		g.Go(func() error {
			n := running.Add(1)
			for {
				p := peak.Load()
				if n <= p || peak.CompareAndSwap(p, n) {
					break
				}
			}
			time.Sleep(3 * time.Millisecond)
			running.Add(-1)
			return nil
		})
	}
	if err := g.Wait(); err != nil || peak.Load() != 2 {
		t.Fatalf("err=%v peak=%d", err, peak.Load())
	}
}

func TestZeroGroupWorks(t *testing.T) {
	var g Group
	boom := errors.New("boom")
	g.Go(func() error { return nil })
	g.Go(func() error { return boom })
	if err := g.Wait(); !errors.Is(err, boom) {
		t.Fatalf("err=%v", err)
	}
}
