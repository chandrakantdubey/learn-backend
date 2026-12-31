package lesson

import (
	"errors"
	"testing"
	"time"
)

func TestCountsWork(t *testing.T) {
	var tr Tracker
	if !tr.Start() || !tr.Start() || tr.InFlight() != 2 {
		t.Fatal("start misbehaved")
	}
	if err := tr.Finish(); err != nil || tr.InFlight() != 1 {
		t.Fatalf("err=%v inflight=%d", err, tr.InFlight())
	}
}

func TestFinishWithoutStartErrors(t *testing.T) {
	var tr Tracker
	if err := tr.Finish(); !errors.Is(err, ErrNothingInFlight) {
		t.Fatalf("err=%v", err)
	}
}

func TestIdleShutdownReturnsAtOnce(t *testing.T) {
	var tr Tracker
	began := time.Now()
	if got := tr.Shutdown(5 * time.Second); got != "drained" || time.Since(began) > time.Second || !tr.Draining() {
		t.Fatalf("got %s after %v", got, time.Since(began))
	}
}

func TestNewWorkIsRefusedWhileDraining(t *testing.T) {
	var tr Tracker
	tr.Shutdown(0)
	if tr.Start() || tr.InFlight() != 0 {
		t.Fatal("work must be refused after shutdown begins")
	}
}

func TestWaitsForInFlightWork(t *testing.T) {
	var tr Tracker
	tr.Start()
	tr.Start()
	go func() { time.Sleep(20 * time.Millisecond); tr.Finish() }()
	go func() { time.Sleep(40 * time.Millisecond); tr.Finish() }()
	if got := tr.Shutdown(2 * time.Second); got != "drained" || tr.InFlight() != 0 {
		t.Fatalf("got %s inflight=%d", got, tr.InFlight())
	}
}

func TestTimesOutWhenWorkNeverFinishes(t *testing.T) {
	var tr Tracker
	tr.Start()
	began := time.Now()
	if got := tr.Shutdown(50 * time.Millisecond); got != "timeout" || time.Since(began) < 40*time.Millisecond {
		t.Fatalf("got %s after %v", got, time.Since(began))
	}
	if tr.InFlight() != 1 || tr.Start() {
		t.Fatal("state must be unchanged after a timeout")
	}
	tr.Finish()
	if got := tr.Shutdown(time.Second); got != "drained" {
		t.Fatalf("got %s", got)
	}
}
