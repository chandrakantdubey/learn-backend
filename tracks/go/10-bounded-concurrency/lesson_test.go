package lesson

import (
	"errors"
	"reflect"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func TestResultsKeepInputOrder(t *testing.T) {
	got, err := MapLimit([]int{1, 2, 3, 4}, 4, func(x int) (int, error) {
		time.Sleep(time.Duration(5-x) * 2 * time.Millisecond)
		return x * 10, nil
	})
	if err != nil || !reflect.DeepEqual(got, []int{10, 20, 30, 40}) {
		t.Fatalf("got=%v err=%v", got, err)
	}
}

func TestNeverExceedsTheLimitButUsesIt(t *testing.T) {
	var running, peak int32
	items := make([]int, 12)
	_, err := MapLimit(items, 3, func(int) (int, error) {
		n := atomic.AddInt32(&running, 1)
		for {
			p := atomic.LoadInt32(&peak)
			if n <= p || atomic.CompareAndSwapInt32(&peak, p, n) {
				break
			}
		}
		time.Sleep(3 * time.Millisecond)
		atomic.AddInt32(&running, -1)
		return 0, nil
	})
	if err != nil || peak != 3 {
		t.Fatalf("peak=%d err=%v", peak, err)
	}
}

func TestEmptyAndInvalidLimit(t *testing.T) {
	got, err := MapLimit([]int{}, 2, func(x int) (int, error) { return x, nil })
	if err != nil || got == nil || len(got) != 0 {
		t.Fatalf("got=%#v err=%v", got, err)
	}
	if _, err := MapLimit([]int{1}, 0, func(x int) (int, error) { return x, nil }); err == nil {
		t.Fatal("limit 0 must fail")
	}
}

func TestFirstErrorStopsNewWork(t *testing.T) {
	boom := errors.New("boom")
	var mu sync.Mutex
	started := map[int]bool{}
	items := make([]int, 50)
	for i := range items {
		items[i] = i
	}
	_, err := MapLimit(items, 2, func(x int) (int, error) {
		mu.Lock()
		started[x] = true
		mu.Unlock()
		time.Sleep(2 * time.Millisecond)
		if x == 1 {
			return 0, boom
		}
		return x, nil
	})
	if !errors.Is(err, boom) {
		t.Fatalf("err=%v", err)
	}
	mu.Lock()
	defer mu.Unlock()
	if len(started) >= 50 || started[49] {
		t.Fatalf("work kept starting after the error: %d started", len(started))
	}
}
