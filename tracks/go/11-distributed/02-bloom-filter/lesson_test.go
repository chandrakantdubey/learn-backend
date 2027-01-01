package lesson

import (
	"fmt"
	"testing"
)

func TestOptimalParams(t *testing.T) {
	if m, k := OptimalParams(1000, 0.01); m != 9586 || k != 7 {
		t.Fatalf("got %d %d", m, k)
	}
	if m, k := OptimalParams(100, 0.1); m != 480 || k != 4 {
		t.Fatalf("got %d %d", m, k)
	}
}

func TestNoFalseNegatives(t *testing.T) {
	m, k := OptimalParams(2000, 0.01)
	b := NewBloom(m, k)
	for i := 0; i < 2000; i++ {
		b.Add(fmt.Sprintf("user-%d", i))
	}
	for i := 0; i < 2000; i++ {
		if !b.Has(fmt.Sprintf("user-%d", i)) {
			t.Fatalf("false negative for %d", i)
		}
	}
}

func TestFalsePositiveRateNearTarget(t *testing.T) {
	m, k := OptimalParams(2000, 0.01)
	b := NewBloom(m, k)
	for i := 0; i < 2000; i++ {
		b.Add(fmt.Sprintf("user-%d", i))
	}
	fp := 0
	for i := 0; i < 10000; i++ {
		if b.Has(fmt.Sprintf("other-%d", i)) {
			fp++
		}
	}
	if float64(fp)/10000 >= 0.02 {
		t.Fatalf("false positive rate %v", float64(fp)/10000)
	}
}

func TestEmptyAndBitsSet(t *testing.T) {
	b := NewBloom(10000, 4)
	if b.Has("a") || b.BitsSet() != 0 {
		t.Fatal("new filter must be empty")
	}
	b.Add("x")
	once := b.BitsSet()
	if once < 1 || once > 4 {
		t.Fatalf("bits set %d", once)
	}
	b.Add("x")
	if b.BitsSet() != once {
		t.Fatal("re-adding must not change the count")
	}
}
