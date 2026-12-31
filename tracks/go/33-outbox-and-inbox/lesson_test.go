package lesson

import (
	"errors"
	"reflect"
	"testing"
)

func TestDataAndEventsCommitTogether(t *testing.T) {
	s := NewStore()
	err := s.Transaction(func(tx *Tx) error {
		tx.Set("order:1", 10)
		tx.Emit("order.placed", "o1")
		tx.Emit("email.queued", "mail")
		return nil
	})
	if v, ok := s.Get("order:1"); err != nil || !ok || v != 10 || s.Pending() != 2 {
		t.Fatalf("err=%v v=%v pending=%d", err, v, s.Pending())
	}
}

func TestFailedTransactionAppliesNothing(t *testing.T) {
	s := NewStore()
	boom := errors.New("rollback")
	err := s.Transaction(func(tx *Tx) error {
		tx.Set("k", 1)
		tx.Emit("t", nil)
		return boom
	})
	if _, ok := s.Get("k"); !errors.Is(err, boom) || ok || s.Pending() != 0 {
		t.Fatalf("err=%v pending=%d", err, s.Pending())
	}
}

func TestWritesAreInvisibleUntilCommit(t *testing.T) {
	s := NewStore()
	var seen bool
	s.Transaction(func(tx *Tx) error {
		tx.Set("k", 1)
		_, seen = s.Get("k")
		return nil
	})
	if _, ok := s.Get("k"); seen || !ok {
		t.Fatalf("seen=%v", seen)
	}
}

func TestRelayPublishesInOrderOnce(t *testing.T) {
	s := NewStore()
	for n := 0; n < 3; n++ {
		s.Transaction(func(tx *Tx) error { tx.Emit("t", n); return nil })
	}
	var got []Event
	sent, err := s.Relay(func(e Event) error { got = append(got, e); return nil })
	if err != nil || sent != 3 || got[0] != (Event{1, "t", 0}) || got[2].ID != 3 {
		t.Fatalf("sent=%d err=%v got=%v", sent, err, got)
	}
	if again, _ := s.Relay(func(Event) error { return nil }); again != 0 || s.Pending() != 0 {
		t.Fatalf("again=%d pending=%d", again, s.Pending())
	}
}

func TestRelayFailureKeepsTheRestPendingAndRetries(t *testing.T) {
	s := NewStore()
	for n := 0; n < 3; n++ {
		s.Transaction(func(tx *Tx) error { tx.Emit("t", n); return nil })
	}
	var published []int
	failed := false
	flaky := func(e Event) error {
		if e.ID == 2 && !failed {
			failed = true
			return errors.New("broker down")
		}
		published = append(published, e.ID)
		return nil
	}
	sent, err := s.Relay(flaky)
	if err == nil || sent != 1 || s.Pending() != 2 || !reflect.DeepEqual(published, []int{1}) {
		t.Fatalf("sent=%d err=%v pending=%d published=%v", sent, err, s.Pending(), published)
	}
	sent, err = s.Relay(flaky)
	if err != nil || sent != 2 || !reflect.DeepEqual(published, []int{1, 2, 3}) {
		t.Fatalf("sent=%d err=%v published=%v", sent, err, published)
	}
}

func TestInboxSkipsDuplicates(t *testing.T) {
	in := NewInbox()
	var calls []int
	for i, id := range []string{"m1", "m1", "m2"} {
		ok, err := in.Process(id, func() error { calls = append(calls, i); return nil })
		if err != nil || ok != (i != 1) {
			t.Fatalf("%s: ok=%v err=%v", id, ok, err)
		}
	}
	if !reflect.DeepEqual(calls, []int{0, 2}) {
		t.Fatalf("calls=%v", calls)
	}
}

func TestFailedHandlerIsNotRecorded(t *testing.T) {
	in := NewInbox()
	if ok, err := in.Process("m1", func() error { return errors.New("bad") }); ok || err == nil {
		t.Fatalf("ok=%v err=%v", ok, err)
	}
	ran := false
	if ok, err := in.Process("m1", func() error { ran = true; return nil }); !ok || err != nil || !ran {
		t.Fatalf("ok=%v err=%v ran=%v", ok, err, ran)
	}
}
