package lesson

import (
	"cmp"
	"reflect"
	"testing"
)

type order struct {
	ID     int
	User   string
	Status string
}

var orders = []order{{1, "ann", "paid"}, {2, "bob", "new"}, {3, "ann", "new"}, {4, "cy", "paid"}}

func ids(os []order) []int { return Map(os, func(o order) int { return o.ID }) }

func TestGroupByKeepsOrder(t *testing.T) {
	groups, keys := GroupBy(orders, func(o order) string { return o.User })
	if !reflect.DeepEqual(keys, []string{"ann", "bob", "cy"}) || !reflect.DeepEqual(ids(groups["ann"]), []int{1, 3}) {
		t.Fatalf("keys=%v groups=%v", keys, groups)
	}
}

func TestIndexByLastWinsAndCountBy(t *testing.T) {
	index := IndexBy(orders, func(o order) string { return o.User })
	if index["ann"].ID != 3 || len(index) != 3 {
		t.Fatalf("index=%v", index)
	}
	counts := CountBy(orders, func(o order) string { return o.Status })
	if !reflect.DeepEqual(counts, map[string]int{"paid": 2, "new": 2}) {
		t.Fatalf("counts=%v", counts)
	}
}

func TestFilterAndMapNeverReturnNil(t *testing.T) {
	paid := Filter(orders, func(o order) bool { return o.Status == "paid" })
	if !reflect.DeepEqual(ids(paid), []int{1, 4}) {
		t.Fatalf("paid=%v", paid)
	}
	if none := Filter(orders, func(order) bool { return false }); none == nil || len(none) != 0 {
		t.Fatalf("none=%#v", none)
	}
	if empty := Map([]int(nil), func(i int) string { return "" }); empty == nil {
		t.Fatal("Map of nil must return an empty slice")
	}
}

func TestSortedKeys(t *testing.T) {
	if got := SortedKeys(map[string]int{"b": 1, "c": 2, "a": 3}); !reflect.DeepEqual(got, []string{"a", "b", "c"}) {
		t.Fatalf("got %v", got)
	}
}

type user struct {
	Name string
	Age  int
}

func TestSortByMultipleKeysIsStableAndCopies(t *testing.T) {
	users := []user{{"cy", 30}, {"ann", 25}, {"bob", 30}, {"dee", 25}}
	byAgeDesc := func(a, b user) int { return cmp.Compare(b.Age, a.Age) }
	byName := func(a, b user) int { return cmp.Compare(a.Name, b.Name) }
	got := Map(SortBy(users, byAgeDesc, byName), func(u user) string { return u.Name })
	if !reflect.DeepEqual(got, []string{"bob", "cy", "ann", "dee"}) {
		t.Fatalf("got %v", got)
	}
	stable := Map(SortBy(users, func(a, b user) int { return cmp.Compare(a.Age, b.Age) }), func(u user) string { return u.Name })
	if !reflect.DeepEqual(stable, []string{"ann", "dee", "cy", "bob"}) {
		t.Fatalf("not stable: %v", stable)
	}
	if users[0].Name != "cy" {
		t.Fatal("SortBy must not modify its input")
	}
}
