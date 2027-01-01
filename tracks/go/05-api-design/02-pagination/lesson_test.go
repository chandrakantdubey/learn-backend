package lesson

import (
	"encoding/base64"
	"errors"
	"reflect"
	"regexp"
	"testing"
)

var items = []Item{{2}, {4}, {6}, {8}, {10}, {12}, {14}}

func ids(p Page) []int {
	out := []int{}
	for _, it := range p.Items {
		out = append(out, it.ID)
	}
	return out
}

func TestCursorRoundTripAndFormat(t *testing.T) {
	c := EncodeCursor(42)
	id, err := DecodeCursor(c)
	if err != nil || id != 42 {
		t.Fatalf("id=%d err=%v", id, err)
	}
	if !regexp.MustCompile(`^[A-Za-z0-9_-]+$`).MatchString(c) {
		t.Fatalf("cursor %q is not url safe", c)
	}
}

func TestInvalidCursors(t *testing.T) {
	enc := func(s string) string { return base64.RawURLEncoding.EncodeToString([]byte(s)) }
	for _, bad := range []string{"!!!", "", enc("not json"), enc(`{"x":1}`), enc(`{"id":"7"}`), enc(`{"id":true}`)} {
		if _, err := DecodeCursor(bad); !errors.Is(err, ErrInvalidCursor) {
			t.Fatalf("%q: err=%v", bad, err)
		}
	}
}

func TestFirstPage(t *testing.T) {
	p, err := Paginate(items, 3, "")
	if err != nil || !reflect.DeepEqual(ids(p), []int{2, 4, 6}) {
		t.Fatalf("p=%+v err=%v", p, err)
	}
	if id, _ := DecodeCursor(p.NextCursor); id != 6 {
		t.Fatalf("cursor id=%d", id)
	}
}

func TestWalkAllPages(t *testing.T) {
	var seen []int
	cursor := ""
	for i := 0; i < 10; i++ {
		p, err := Paginate(items, 3, cursor)
		if err != nil {
			t.Fatal(err)
		}
		seen = append(seen, ids(p)...)
		cursor = p.NextCursor
		if cursor == "" {
			break
		}
	}
	if !reflect.DeepEqual(seen, []int{2, 4, 6, 8, 10, 12, 14}) {
		t.Fatalf("seen=%v", seen)
	}
}

func TestExactLastPageHasNoCursor(t *testing.T) {
	p, _ := Paginate(items, 7, "")
	if p.NextCursor != "" || len(p.Items) != 7 {
		t.Fatalf("p=%+v", p)
	}
}

func TestStableWhenRowsInsertedBeforeCursor(t *testing.T) {
	p, _ := Paginate(items, 3, "")
	grown := append([]Item{{1}}, items...)
	next, _ := Paginate(grown, 3, p.NextCursor)
	if !reflect.DeepEqual(ids(next), []int{8, 10, 12}) {
		t.Fatalf("got %v", ids(next))
	}
}

func TestLimitClampedAndEmptyPageNonNil(t *testing.T) {
	many := make([]Item, 300)
	for i := range many {
		many[i] = Item{i + 1}
	}
	if p, _ := Paginate(many, 1000, ""); len(p.Items) != 100 {
		t.Fatalf("len=%d", len(p.Items))
	}
	if p, _ := Paginate(many, 0, ""); len(p.Items) != 1 {
		t.Fatalf("len=%d", len(p.Items))
	}
	if p, _ := Paginate(nil, 5, ""); p.Items == nil || len(p.Items) != 0 {
		t.Fatalf("items=%#v", p.Items)
	}
}

func TestBadCursorErrors(t *testing.T) {
	if _, err := Paginate(items, 3, "garbage!"); !errors.Is(err, ErrInvalidCursor) {
		t.Fatalf("err=%v", err)
	}
}
