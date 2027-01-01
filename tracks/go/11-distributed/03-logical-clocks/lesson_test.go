package lesson

import (
	"reflect"
	"testing"
)

func TestLamport(t *testing.T) {
	var c Lamport
	if c.Time() != 0 || c.Tick() != 1 || c.Send() != 2 || c.Receive(10) != 11 || c.Receive(3) != 12 || c.Time() != 12 {
		t.Fatal("unexpected lamport sequence")
	}
}

func TestVectorSendReturnsACopy(t *testing.T) {
	a := NewVector("a")
	sent := a.Send()
	if !reflect.DeepEqual(sent, map[string]int{"a": 1}) {
		t.Fatalf("sent=%v", sent)
	}
	sent["a"] = 99
	if a.Snapshot()["a"] != 1 {
		t.Fatal("send must return a copy")
	}
}

func TestVectorReceiveMergesThenIncrements(t *testing.T) {
	a, b := NewVector("a"), NewVector("b")
	a.Tick()
	a.Tick()
	b.Tick()
	b.Receive(a.Send())
	if got := b.Snapshot(); !reflect.DeepEqual(got, map[string]int{"a": 3, "b": 2}) {
		t.Fatalf("got %v", got)
	}
}

func TestCompare(t *testing.T) {
	cases := []struct {
		a, b map[string]int
		want string
	}{
		{map[string]int{}, map[string]int{}, "equal"},
		{map[string]int{"a": 1}, map[string]int{"a": 2}, "before"},
		{map[string]int{"a": 2, "b": 1}, map[string]int{"a": 1}, "after"},
		{map[string]int{"a": 1}, map[string]int{"a": 1, "b": 1}, "before"},
		{map[string]int{"a": 2}, map[string]int{"b": 1}, "concurrent"},
	}
	for _, c := range cases {
		if got := CompareVectors(c.a, c.b); got != c.want {
			t.Fatalf("%v vs %v: got %s want %s", c.a, c.b, got, c.want)
		}
	}
}

func TestCausalityAndConcurrency(t *testing.T) {
	a, b, c := NewVector("a"), NewVector("b"), NewVector("c")
	m := a.Send()
	b.Receive(m)
	if CompareVectors(m, b.Snapshot()) != "before" {
		t.Fatal("a send must be before the matching receive")
	}
	c.Tick()
	if CompareVectors(b.Snapshot(), c.Snapshot()) != "concurrent" {
		t.Fatal("independent events must be concurrent")
	}
}
