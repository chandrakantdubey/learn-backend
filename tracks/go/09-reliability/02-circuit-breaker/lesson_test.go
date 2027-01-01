package lesson

import (
	"errors"
	"testing"
	"time"
)

var errDown = errors.New("down")

func setup() (*Breaker, *time.Time) {
	now := time.Unix(0, 0)
	return NewBreaker(3, 10*time.Second, func() time.Time { return now }), &now
}

func ok() error   { return nil }
func fail() error { return errDown }

func trip(t *testing.T, b *Breaker) {
	t.Helper()
	for i := 0; i < 3; i++ {
		if err := b.Call(fail); !errors.Is(err, errDown) {
			t.Fatalf("call %d: %v", i, err)
		}
	}
}

func TestClosedPassesThrough(t *testing.T) {
	b, _ := setup()
	if err := b.Call(ok); err != nil || b.State() != "closed" {
		t.Fatalf("err=%v state=%s", err, b.State())
	}
}

func TestOpensAfterConsecutiveFailuresAndFailsFast(t *testing.T) {
	b, _ := setup()
	trip(t, b)
	if b.State() != "open" {
		t.Fatalf("state=%s", b.State())
	}
	called := false
	err := b.Call(func() error { called = true; return nil })
	if !errors.Is(err, ErrOpen) || called {
		t.Fatalf("err=%v called=%v", err, called)
	}
}

func TestSuccessResetsFailureCount(t *testing.T) {
	b, _ := setup()
	b.Call(fail)
	b.Call(fail)
	b.Call(ok)
	b.Call(fail)
	b.Call(fail)
	if b.State() != "closed" {
		t.Fatalf("state=%s", b.State())
	}
}

func TestHalfOpenSuccessCloses(t *testing.T) {
	b, now := setup()
	trip(t, b)
	*now = now.Add(10 * time.Second)
	if b.State() != "half_open" {
		t.Fatalf("state=%s", b.State())
	}
	if err := b.Call(ok); err != nil || b.State() != "closed" {
		t.Fatalf("err=%v state=%s", err, b.State())
	}
}

func TestHalfOpenFailureReopensAndRestartsTimer(t *testing.T) {
	b, now := setup()
	trip(t, b)
	*now = now.Add(10 * time.Second)
	b.Call(fail)
	if b.State() != "open" {
		t.Fatalf("state=%s", b.State())
	}
	*now = now.Add(9 * time.Second)
	if b.State() != "open" {
		t.Fatalf("state=%s", b.State())
	}
	*now = now.Add(1 * time.Second)
	if b.State() != "half_open" {
		t.Fatalf("state=%s", b.State())
	}
}

func TestOnlyOneProbeWhileHalfOpen(t *testing.T) {
	b, now := setup()
	trip(t, b)
	*now = now.Add(10 * time.Second)
	var nested error
	err := b.Call(func() error {
		nested = b.Call(ok)
		return nil
	})
	if err != nil || !errors.Is(nested, ErrOpen) {
		t.Fatalf("err=%v nested=%v", err, nested)
	}
}
