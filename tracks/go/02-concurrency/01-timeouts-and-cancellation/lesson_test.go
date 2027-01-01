package lesson

import (
	"context"
	"errors"
	"sync/atomic"
	"testing"
	"time"
)

type fn = func(ctx context.Context) (any, error)

func after(d time.Duration, v any, err error) fn {
	return func(ctx context.Context) (any, error) {
		select {
		case <-time.After(d):
			return v, err
		case <-ctx.Done():
			return nil, ctx.Err()
		}
	}
}

func TestWithTimeoutReturnsTheResultInTime(t *testing.T) {
	v, err := WithTimeout(context.Background(), time.Second, after(5*time.Millisecond, "ok", nil))
	if err != nil || v != "ok" {
		t.Fatalf("v=%v err=%v", v, err)
	}
}

func TestWithTimeoutExpiresAndSignalsTheWork(t *testing.T) {
	var sawCancel atomic.Bool
	slow := func(ctx context.Context) (any, error) {
		<-ctx.Done()
		sawCancel.Store(true)
		return nil, ctx.Err()
	}
	started := time.Now()
	_, err := WithTimeout(context.Background(), 20*time.Millisecond, slow)
	if !errors.Is(err, context.DeadlineExceeded) || time.Since(started) > time.Second {
		t.Fatalf("err=%v after %v", err, time.Since(started))
	}
	time.Sleep(20 * time.Millisecond)
	if !sawCancel.Load() {
		t.Fatal("the function never saw its context end")
	}
}

func TestWithTimeoutDoesNotWaitForFunctionsThatIgnoreTheContext(t *testing.T) {
	stubborn := func(ctx context.Context) (any, error) {
		time.Sleep(300 * time.Millisecond)
		return "late", nil
	}
	started := time.Now()
	_, err := WithTimeout(context.Background(), 20*time.Millisecond, stubborn)
	if !errors.Is(err, context.DeadlineExceeded) || time.Since(started) > 200*time.Millisecond {
		t.Fatalf("err=%v after %v", err, time.Since(started))
	}
}

func TestWithTimeoutPropagatesErrorsAndParentCancellation(t *testing.T) {
	boom := errors.New("boom")
	if _, err := WithTimeout(context.Background(), time.Second, after(0, nil, boom)); !errors.Is(err, boom) {
		t.Fatalf("err=%v", err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := WithTimeout(ctx, time.Second, after(time.Second, "x", nil)); !errors.Is(err, context.Canceled) {
		t.Fatalf("err=%v", err)
	}
}

func TestRaceFirstSuccessWinsAndLosersSeeCancellation(t *testing.T) {
	var cancelled atomic.Int32
	loser := func(d time.Duration) fn {
		return func(ctx context.Context) (any, error) {
			select {
			case <-time.After(d):
				return "loser", nil
			case <-ctx.Done():
				cancelled.Add(1)
				return nil, ctx.Err()
			}
		}
	}
	v, err := Race(context.Background(), []fn{loser(5 * time.Second), after(5*time.Millisecond, "fast", nil), loser(5 * time.Second)})
	if err != nil || v != "fast" {
		t.Fatalf("v=%v err=%v", v, err)
	}
	time.Sleep(50 * time.Millisecond)
	if cancelled.Load() != 2 {
		t.Fatalf("cancelled=%d, want 2", cancelled.Load())
	}
}

func TestRaceIgnoresFailuresWhileOthersRun(t *testing.T) {
	v, err := Race(context.Background(), []fn{after(0, nil, errors.New("down")), after(10*time.Millisecond, "b", nil)})
	if err != nil || v != "b" {
		t.Fatalf("v=%v err=%v", v, err)
	}
}

func TestRaceAllFailed(t *testing.T) {
	a, b := errors.New("a"), errors.New("b")
	_, err := Race(context.Background(), []fn{after(0, nil, a), after(5*time.Millisecond, nil, b)})
	var af *AllFailedError
	if !errors.As(err, &af) || len(af.Errors) != 2 || !errors.Is(af.Errors[0], a) || !errors.Is(af.Errors[1], b) {
		t.Fatalf("err=%v", err)
	}
	if _, err := Race(context.Background(), nil); !errors.As(err, &af) {
		t.Fatalf("empty race err=%v", err)
	}
}
