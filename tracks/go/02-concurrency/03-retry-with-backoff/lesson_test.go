package lesson

import (
	"errors"
	"fmt"
	"reflect"
	"testing"
	"time"
)

var errTransient = errors.New("transient")
var errFatal = errors.New("fatal")

func flaky(failures int, err error) (func() error, *int) {
	calls := 0
	return func() error {
		calls++
		if calls <= failures {
			return fmt.Errorf("attempt %d: %w", calls, err)
		}
		return nil
	}, &calls
}

func run(fn func() error, attempts int, rnd float64) (error, []time.Duration) {
	var delays []time.Duration
	err := Retry(fn, attempts, 100*time.Millisecond, time.Second,
		func(d time.Duration) { delays = append(delays, d) },
		func() float64 { return rnd },
		func(e error) bool { return errors.Is(e, errTransient) })
	return err, delays
}

func TestSuccessFirstTryDoesNotSleep(t *testing.T) {
	fn, _ := flaky(0, errTransient)
	if err, delays := run(fn, 5, 1); err != nil || len(delays) != 0 {
		t.Fatalf("err=%v delays=%v", err, delays)
	}
}

func TestBackoffDoublesAndIsCapped(t *testing.T) {
	fn, _ := flaky(5, errTransient)
	err, delays := run(fn, 6, 1)
	want := []time.Duration{100 * time.Millisecond, 200 * time.Millisecond, 400 * time.Millisecond, 800 * time.Millisecond, time.Second}
	if err != nil || !reflect.DeepEqual(delays, want) {
		t.Fatalf("err=%v delays=%v", err, delays)
	}
}

func TestJitterScalesTheDelay(t *testing.T) {
	fn, _ := flaky(2, errTransient)
	_, delays := run(fn, 5, 0.5)
	want := []time.Duration{50 * time.Millisecond, 100 * time.Millisecond}
	if !reflect.DeepEqual(delays, want) {
		t.Fatalf("delays=%v", delays)
	}
}

func TestGivesUpWithLastErrorAndNoFinalSleep(t *testing.T) {
	fn, calls := flaky(10, errTransient)
	err, delays := run(fn, 3, 1)
	if !errors.Is(err, errTransient) || err.Error() != "attempt 3: transient" {
		t.Fatalf("err=%v", err)
	}
	if *calls != 3 || len(delays) != 2 {
		t.Fatalf("calls=%d delays=%v", *calls, delays)
	}
}

func TestNonRetryableErrorsReturnAtOnce(t *testing.T) {
	fn, calls := flaky(5, errFatal)
	err, delays := run(fn, 5, 1)
	if !errors.Is(err, errFatal) || *calls != 1 || len(delays) != 0 {
		t.Fatalf("err=%v calls=%d delays=%v", err, *calls, delays)
	}
}
