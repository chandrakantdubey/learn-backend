package lesson

import (
	"reflect"
	"testing"
)

var rules = Rules{
	Sortable:   []string{"created", "name"},
	Filterable: map[string][]string{"status": {"open", "closed"}, "priority": {"low", "high"}},
}

func TestValidQuery(t *testing.T) {
	q := ParseListQuery(map[string]string{"sort": "-created,name", "status": "open,closed", "priority": "high"}, rules)
	want := Query{
		OK:      true,
		Sort:    []SortKey{{"created", true}, {"name", false}},
		Filters: map[string][]string{"status": {"open", "closed"}, "priority": {"high"}},
		Errors:  map[string]string{},
	}
	if !reflect.DeepEqual(q, want) {
		t.Fatalf("got %+v", q)
	}
}

func TestEmptyQuery(t *testing.T) {
	q := ParseListQuery(map[string]string{}, rules)
	if !q.OK || len(q.Sort) != 0 || q.Filters == nil || q.Errors == nil || len(q.Filters) != 0 {
		t.Fatalf("got %+v", q)
	}
}

func TestInvalidSortFieldIncludingInjection(t *testing.T) {
	for _, bad := range []string{"password", "name; DROP TABLE users", "-secret", "created,created"} {
		q := ParseListQuery(map[string]string{"sort": bad}, rules)
		if q.OK || !reflect.DeepEqual(q.Errors, map[string]string{"sort": "invalid_sort_field"}) {
			t.Fatalf("%q: got %+v", bad, q)
		}
	}
}

func TestInvalidFilterValue(t *testing.T) {
	q := ParseListQuery(map[string]string{"status": "open,archived", "priority": ""}, rules)
	want := map[string]string{"status": "invalid_value", "priority": "invalid_value"}
	if !reflect.DeepEqual(q.Errors, want) {
		t.Fatalf("got %v", q.Errors)
	}
}

func TestUnknownParameter(t *testing.T) {
	q := ParseListQuery(map[string]string{"role": "admin", "status": "open"}, rules)
	if !reflect.DeepEqual(q.Errors, map[string]string{"role": "unknown_parameter"}) || len(q.Filters) != 0 || len(q.Sort) != 0 {
		t.Fatalf("got %+v", q)
	}
}

func TestAllErrorsReportedTogether(t *testing.T) {
	q := ParseListQuery(map[string]string{"sort": "x", "status": "z", "foo": "1"}, rules)
	want := map[string]string{"sort": "invalid_sort_field", "status": "invalid_value", "foo": "unknown_parameter"}
	if !reflect.DeepEqual(q.Errors, want) {
		t.Fatalf("got %v", q.Errors)
	}
}

func TestBlankSortEntriesAreIgnored(t *testing.T) {
	q := ParseListQuery(map[string]string{"sort": " name , ,"}, rules)
	if !q.OK || !reflect.DeepEqual(q.Sort, []SortKey{{"name", false}}) {
		t.Fatalf("got %+v", q)
	}
}
