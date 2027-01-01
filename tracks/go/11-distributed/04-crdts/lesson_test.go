package lesson

import (
	"reflect"
	"testing"
)

func TestGCounterConvergesIdempotently(t *testing.T) {
	a, b := NewGCounter("a"), NewGCounter("b")
	a.Increment(3)
	b.Increment(4)
	a.Merge(b)
	b.Merge(a)
	a.Merge(b)
	if a.Value() != 7 || b.Value() != 7 || !reflect.DeepEqual(a.State(), map[string]uint64{"a": 3, "b": 4}) {
		t.Fatalf("a=%v b=%v", a.State(), b.State())
	}
}

func TestGCounterMergeDoesNotAlias(t *testing.T) {
	a, b := NewGCounter("a"), NewGCounter("b")
	b.Increment(1)
	a.Merge(b)
	b.Increment(5)
	a.State()["b"] = 99
	if a.Value() != 1 {
		t.Fatalf("value=%d", a.Value())
	}
}

func TestMergeOrderDoesNotMatter(t *testing.T) {
	reps := []*GCounter{NewGCounter("a"), NewGCounter("b"), NewGCounter("c")}
	for i, r := range reps {
		r.Increment(uint64(i + 1))
	}
	x, y := NewGCounter("x"), NewGCounter("y")
	for _, r := range reps {
		x.Merge(r)
	}
	for i := len(reps) - 1; i >= 0; i-- {
		y.Merge(reps[i])
	}
	if x.Value() != 6 || y.Value() != 6 {
		t.Fatalf("x=%d y=%d", x.Value(), y.Value())
	}
}

func TestPNCounter(t *testing.T) {
	a, b := NewPNCounter("a"), NewPNCounter("b")
	a.Increment(10)
	b.Decrement(13)
	a.Merge(b)
	b.Merge(a)
	if a.Value() != -3 || b.Value() != -3 {
		t.Fatalf("a=%d b=%d", a.Value(), b.Value())
	}
}

func TestLWWRegister(t *testing.T) {
	clock := map[string]int64{"a": 1, "b": 2}
	a := NewLWWRegister[string]("a", func() int64 { return clock["a"] })
	b := NewLWWRegister[string]("b", func() int64 { return clock["b"] })
	if _, ok := a.Get(); ok {
		t.Fatal("unset register")
	}
	a.Set("old")
	b.Set("new")
	a.Merge(b)
	b.Merge(a)
	if v, _ := a.Get(); v != "new" {
		t.Fatalf("a=%q", v)
	}
	clock["a"], clock["b"] = 5, 5
	a.Set("from-a")
	b.Set("from-b")
	a.Merge(b)
	b.Merge(a)
	va, _ := a.Get()
	vb, _ := b.Get()
	if va != "from-b" || vb != "from-b" {
		t.Fatalf("a=%q b=%q", va, vb)
	}
	empty := NewLWWRegister[string]("z", func() int64 { return 9 })
	a.Merge(empty)
	if v, _ := a.Get(); v != "from-b" {
		t.Fatal("merging an unset register must not erase the value")
	}
}

func TestORSet(t *testing.T) {
	s := NewORSet("a")
	s.Add("x")
	s.Add("y")
	s.Remove("x")
	if s.Has("x") || !reflect.DeepEqual(s.Values(), []string{"y"}) {
		t.Fatalf("values=%v", s.Values())
	}
	a, b := NewORSet("a"), NewORSet("b")
	a.Add("x")
	b.Merge(a)
	b.Remove("x")
	a.Add("x")
	a.Merge(b)
	b.Merge(a)
	if !a.Has("x") || !b.Has("x") {
		t.Fatal("a concurrent add must survive")
	}
	c, d := NewORSet("c"), NewORSet("d")
	c.Add("x")
	d.Merge(c)
	d.Remove("x")
	c.Merge(d)
	if c.Has("x") || len(c.Values()) != 0 {
		t.Fatal("an observed remove must propagate")
	}
}
