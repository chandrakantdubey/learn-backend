package lesson

import (
	"errors"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func TestOnceRunsOnceAcrossGoroutines(t *testing.T) {
	var calls atomic.Int32
	get := Once(func() (string, error) {
		calls.Add(1)
		time.Sleep(5 * time.Millisecond)
		return "ready", nil
	})
	var wg sync.WaitGroup
	for i := 0; i < 20; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if v, err := get(); v != "ready" || err != nil {
				t.Errorf("v=%q err=%v", v, err)
			}
		}()
	}
	wg.Wait()
	if calls.Load() != 1 {
		t.Fatalf("calls=%d", calls.Load())
	}
}

func TestOnceRemembersTheError(t *testing.T) {
	boom := errors.New("no config")
	n := 0
	get := Once(func() (int, error) { n++; return 0, boom })
	_, e1 := get()
	_, e2 := get()
	if !errors.Is(e1, boom) || !errors.Is(e2, boom) || n != 1 {
		t.Fatalf("e1=%v e2=%v n=%d", e1, e2, n)
	}
}

func TestMemoizeCachesPerKeyAndIsRaceFree(t *testing.T) {
	square, calls := Memoize(func(x int) int { return x * x })
	if square(3) != 9 || square(3) != 9 || square(4) != 16 || calls() != 2 {
		t.Fatalf("calls=%d", calls())
	}
	var wg sync.WaitGroup
	for i := 0; i < 50; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			if square(i%5) != (i%5)*(i%5) {
				t.Errorf("wrong value")
			}
		}(i)
	}
	wg.Wait()
	before := calls()
	for i := 0; i < 5; i++ {
		square(i)
	}
	if calls() != before {
		t.Fatal("cached keys must not call fn again")
	}
}

func TestTTLCacheExpiresAndDoesNotCacheErrors(t *testing.T) {
	now := time.Unix(0, 0)
	clock := func() time.Time { return now }
	loads := 0
	fail := true
	get := TTLCache(10*time.Second, clock, func(k string) (int, error) {
		loads++
		if fail {
			fail = false
			return 0, errors.New("down")
		}
		return loads, nil
	})
	if _, err := get("a"); err == nil {
		t.Fatal("first load fails")
	}
	if v, _ := get("a"); v != 2 {
		t.Fatalf("v=%d (errors must not be cached)", v)
	}
	now = now.Add(9 * time.Second)
	if v, _ := get("a"); v != 2 {
		t.Fatalf("v=%d (still fresh)", v)
	}
	now = now.Add(time.Second)
	if v, _ := get("a"); v != 3 {
		t.Fatalf("v=%d (expired at exactly ttl)", v)
	}
}

func TestIDGeneratorIsIndependentAndConcurrencySafe(t *testing.T) {
	a, b := IDGenerator("ord"), IDGenerator("usr")
	if a() != "ord-1" || a() != "ord-2" || b() != "usr-1" {
		t.Fatal("wrong sequence")
	}
	next := IDGenerator("x")
	seen := sync.Map{}
	var wg sync.WaitGroup
	for i := 0; i < 100; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if _, dup := seen.LoadOrStore(next(), true); dup {
				t.Error("duplicate id")
			}
		}()
	}
	wg.Wait()
}
