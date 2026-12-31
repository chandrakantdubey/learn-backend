package lesson

import (
	"errors"
	"reflect"
	"testing"
)

func setup() (*JobQueue, *float64) {
	t := 0.0
	return NewJobQueue(3, 10, 30, func() float64 { return t }), &t
}

func TestFIFOAndAck(t *testing.T) {
	q, _ := setup()
	if q.Enqueue("a") != 1 || q.Enqueue("b") != 2 {
		t.Fatal("ids must be 1, 2")
	}
	if j, ok := q.Reserve(); !ok || j != (Job{1, "a", 1}) {
		t.Fatalf("j=%+v", j)
	}
	if j, ok := q.Reserve(); !ok || j.Payload != "b" {
		t.Fatalf("j=%+v", j)
	}
	if _, ok := q.Reserve(); ok {
		t.Fatal("nothing left to reserve")
	}
	if err := q.Ack(1); err != nil || q.Pending() != 1 {
		t.Fatalf("err=%v pending=%d", err, q.Pending())
	}
}

func TestAckRequiresReservation(t *testing.T) {
	q, _ := setup()
	id := q.Enqueue("a")
	if err := q.Ack(id); !errors.Is(err, ErrNotReserved) {
		t.Fatalf("err=%v", err)
	}
	if err := q.Nack(99, "x"); !errors.Is(err, ErrNotReserved) {
		t.Fatalf("err=%v", err)
	}
}

func TestNackBacksOffExponentially(t *testing.T) {
	q, now := setup()
	q.Enqueue("a")
	j, _ := q.Reserve()
	q.Nack(j.ID, "e1")
	for _, at := range []float64{0, 9} {
		*now = at
		if _, ok := q.Reserve(); ok {
			t.Fatalf("job ready too early at %v", at)
		}
	}
	*now = 10
	j, ok := q.Reserve()
	if !ok || j.Attempts != 2 {
		t.Fatalf("j=%+v ok=%v", j, ok)
	}
	q.Nack(j.ID, "e2")
	*now = 29
	if _, ok := q.Reserve(); ok {
		t.Fatal("second backoff is 20s")
	}
	*now = 30
	if j, ok := q.Reserve(); !ok || j.Attempts != 3 {
		t.Fatalf("j=%+v ok=%v", j, ok)
	}
}

func TestDeadLetterAfterMaxAttempts(t *testing.T) {
	q, now := setup()
	q.Enqueue("poison")
	for n := 1; n <= 3; n++ {
		*now += 1000
		j, ok := q.Reserve()
		if !ok || j.Attempts != n {
			t.Fatalf("attempt %d: j=%+v", n, j)
		}
		q.Nack(j.ID, "boom")
	}
	want := []DeadJob{{1, "poison", 3, "boom"}}
	if !reflect.DeepEqual(q.Dead(), want) || q.Pending() != 0 {
		t.Fatalf("dead=%v pending=%d", q.Dead(), q.Pending())
	}
	*now += 1000
	if _, ok := q.Reserve(); ok {
		t.Fatal("dead jobs must not be reserved")
	}
}

func TestVisibilityTimeoutReleasesJob(t *testing.T) {
	q, now := setup()
	q.Enqueue("a")
	q.Reserve()
	*now = 29
	if _, ok := q.Reserve(); ok {
		t.Fatal("still invisible")
	}
	*now = 30
	if j, ok := q.Reserve(); !ok || j.Attempts != 2 {
		t.Fatalf("j=%+v ok=%v", j, ok)
	}
}

func TestTimeoutsAlsoDeadLetter(t *testing.T) {
	q, now := setup()
	q.Enqueue("a")
	for i := 0; i < 3; i++ {
		q.Reserve()
		*now += 30
	}
	if _, ok := q.Reserve(); ok {
		t.Fatal("job should be dead")
	}
	want := []DeadJob{{1, "a", 3, "timeout"}}
	if !reflect.DeepEqual(q.Dead(), want) {
		t.Fatalf("dead=%v", q.Dead())
	}
}

func TestDeadIsNeverNil(t *testing.T) {
	q, _ := setup()
	if q.Dead() == nil {
		t.Fatal("Dead() must return a non-nil slice")
	}
}
