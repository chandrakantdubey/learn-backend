package lesson

import (
	"fmt"
	"reflect"
	"testing"
)

func keys() []string {
	out := make([]string, 5000)
	for i := range out {
		out[i] = fmt.Sprintf("key-%d", i)
	}
	return out
}

func ringOf(vnodes int, names ...string) *Ring {
	r := NewRing(vnodes)
	for _, n := range names {
		r.AddNode(n)
	}
	return r
}

func TestEmpty(t *testing.T) {
	r := NewRing(10)
	if _, ok := r.GetNode("a"); ok {
		t.Fatal("empty ring should have no owner")
	}
	if got := r.GetNodes("a", 2); got == nil || len(got) != 0 {
		t.Fatalf("got %#v", got)
	}
}

func TestIdempotentAndDeterministic(t *testing.T) {
	r := NewRing(100)
	r.AddNode("b")
	r.AddNode("a")
	r.AddNode("a")
	r.RemoveNode("zzz")
	if !reflect.DeepEqual(r.Nodes(), []string{"a", "b"}) {
		t.Fatalf("nodes=%v", r.Nodes())
	}
	for _, k := range keys()[:50] {
		a, _ := r.GetNode(k)
		b, _ := r.GetNode(k)
		if a != b {
			t.Fatal("not deterministic")
		}
	}
}

func TestLoadIsSpread(t *testing.T) {
	r := ringOf(200, "a", "b", "c", "d")
	counts := map[string]int{}
	for _, k := range keys() {
		n, _ := r.GetNode(k)
		counts[n]++
	}
	for _, n := range []string{"a", "b", "c", "d"} {
		if counts[n] < 750 || counts[n] > 1750 {
			t.Fatalf("counts=%v", counts)
		}
	}
}

func TestAddingANodeMovesAboutOneNthOnlyToIt(t *testing.T) {
	r := ringOf(200, "a", "b", "c", "d")
	before := map[string]string{}
	for _, k := range keys() {
		before[k], _ = r.GetNode(k)
	}
	r.AddNode("e")
	moved := 0
	for _, k := range keys() {
		now, _ := r.GetNode(k)
		if now != before[k] {
			moved++
			if now != "e" {
				t.Fatalf("key moved to %s, not the new node", now)
			}
		}
	}
	if moved < 500 || moved > 1500 {
		t.Fatalf("moved=%d", moved)
	}
}

func TestRemovingANodeMovesOnlyItsKeys(t *testing.T) {
	r := ringOf(100, "a", "b", "c")
	before := map[string]string{}
	for _, k := range keys() {
		before[k], _ = r.GetNode(k)
	}
	r.RemoveNode("b")
	for _, k := range keys() {
		now, _ := r.GetNode(k)
		if before[k] != "b" && now != before[k] {
			t.Fatalf("%s moved from %s to %s", k, before[k], now)
		}
		if now == "b" {
			t.Fatal("removed node still owns keys")
		}
	}
}

func TestGetNodesDistinctPrimaryFirst(t *testing.T) {
	r := ringOf(50, "a", "b", "c")
	for _, k := range keys()[:200] {
		owners := r.GetNodes(k, 3)
		seen := map[string]bool{}
		for _, o := range owners {
			seen[o] = true
		}
		primary, _ := r.GetNode(k)
		if len(owners) != 3 || len(seen) != 3 || owners[0] != primary {
			t.Fatalf("owners=%v primary=%s", owners, primary)
		}
	}
	if got := r.GetNodes("x", 10); len(got) != 3 {
		t.Fatalf("got %v", got)
	}
}
