package lesson

import (
	"math"
	"testing"
)

func setup() (*TokenBucket, *float64) {
	t := 100.0
	return NewTokenBucket(3, 1, func() float64 { return t }), &t
}

func allowN(b *TokenBucket, n int) []bool {
	out := make([]bool, n)
	for i := range out {
		out[i] = b.Allow(1)
	}
	return out
}

func eq(a, b []bool) bool {
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return len(a) == len(b)
}

func TestStartsFullAndAllowsBurst(t *testing.T) {
	b, _ := setup()
	if got := allowN(b, 4); !eq(got, []bool{true, true, true, false}) {
		t.Fatalf("got %v", got)
	}
}

func TestRefillsOverTime(t *testing.T) {
	b, clock := setup()
	allowN(b, 3)
	*clock += 1
	if got := allowN(b, 2); !eq(got, []bool{true, false}) {
		t.Fatalf("got %v", got)
	}
}

func TestNeverExceedsCapacity(t *testing.T) {
	b, clock := setup()
	*clock += 1000
	if got := allowN(b, 4); !eq(got, []bool{true, true, true, false}) {
		t.Fatalf("got %v", got)
	}
}

func TestFractionalRefill(t *testing.T) {
	b, clock := setup()
	allowN(b, 3)
	*clock += 0.5
	if b.Allow(1) {
		t.Fatal("0.5 tokens must not allow 1")
	}
	*clock += 0.5
	if !b.Allow(1) {
		t.Fatal("1 token should allow")
	}
}

func TestCostAndFailedRequestsSpendNothing(t *testing.T) {
	b, _ := setup()
	if !b.Allow(2) || b.Allow(2) || !b.Allow(1) {
		t.Fatal("unexpected allow sequence")
	}
}

func TestRetryAfter(t *testing.T) {
	b, clock := setup()
	if b.RetryAfter(1) != 0 {
		t.Fatal("full bucket should be 0")
	}
	b.Allow(3)
	if math.Abs(b.RetryAfter(1)-1) > 1e-9 {
		t.Fatalf("got %v", b.RetryAfter(1))
	}
	*clock += 0.25
	if math.Abs(b.RetryAfter(2)-1.75) > 1e-9 {
		t.Fatalf("got %v", b.RetryAfter(2))
	}
	if !math.IsInf(b.RetryAfter(4), 1) || b.Allow(4) {
		t.Fatal("cost above capacity must be impossible")
	}
}
