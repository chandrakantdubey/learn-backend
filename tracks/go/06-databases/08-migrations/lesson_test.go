package lesson

import (
	"errors"
	"fmt"
	"reflect"
	"testing"
)

func m(v int) Migration { return Migration{v, fmt.Sprintf("m%d", v), fmt.Sprintf("SQL %d", v)} }

type recorder struct {
	executed []string
	recorded []int
}

func (r *recorder) run(migs []Migration, applied []int) ([]int, error) {
	return Migrate(migs, applied,
		func(s string) error { r.executed = append(r.executed, s); return nil },
		func(v int) error { r.recorded = append(r.recorded, v); return nil })
}

func TestAppliesEverythingInVersionOrder(t *testing.T) {
	var r recorder
	got, err := r.run([]Migration{m(3), m(1), m(2)}, nil)
	if err != nil || !reflect.DeepEqual(got, []int{1, 2, 3}) {
		t.Fatalf("got=%v err=%v", got, err)
	}
	if !reflect.DeepEqual(r.executed, []string{"SQL 1", "SQL 2", "SQL 3"}) || !reflect.DeepEqual(r.recorded, []int{1, 2, 3}) {
		t.Fatalf("executed=%v recorded=%v", r.executed, r.recorded)
	}
}

func TestSkipsApplied(t *testing.T) {
	var r recorder
	got, _ := r.run([]Migration{m(1), m(2), m(3)}, []int{1, 2})
	if !reflect.DeepEqual(got, []int{3}) || !reflect.DeepEqual(r.executed, []string{"SQL 3"}) {
		t.Fatalf("got=%v executed=%v", got, r.executed)
	}
}

func TestNothingToDo(t *testing.T) {
	var r recorder
	got, err := r.run([]Migration{m(1)}, []int{1})
	if err != nil || got == nil || len(got) != 0 || len(r.executed) != 0 {
		t.Fatalf("got=%#v err=%v", got, err)
	}
}

func TestValidationHappensBeforeRunningAnything(t *testing.T) {
	cases := []struct {
		migs    []Migration
		applied []int
		want    error
	}{
		{[]Migration{m(1), m(1)}, nil, ErrDuplicateVersion},
		{[]Migration{m(1)}, []int{1, 9}, ErrUnknownApplied},
		{[]Migration{m(1), m(2), m(3)}, []int{1, 3}, ErrOutOfOrder},
	}
	for _, c := range cases {
		var r recorder
		if _, err := r.run(c.migs, c.applied); !errors.Is(err, c.want) {
			t.Fatalf("want %v, got %v", c.want, err)
		}
		if len(r.executed) != 0 || len(r.recorded) != 0 {
			t.Fatalf("ran something before validating: %v", r.executed)
		}
	}
}

func TestFailureStopsAndDoesNotRecord(t *testing.T) {
	var executed []string
	var recorded []int
	boom := errors.New("syntax error")
	got, err := Migrate([]Migration{m(1), m(2), m(3)}, nil,
		func(s string) error {
			executed = append(executed, s)
			if s == "SQL 2" {
				return boom
			}
			return nil
		},
		func(v int) error { recorded = append(recorded, v); return nil })
	if !errors.Is(err, boom) || !reflect.DeepEqual(got, []int{1}) {
		t.Fatalf("got=%v err=%v", got, err)
	}
	if !reflect.DeepEqual(executed, []string{"SQL 1", "SQL 2"}) || !reflect.DeepEqual(recorded, []int{1}) {
		t.Fatalf("executed=%v recorded=%v", executed, recorded)
	}
}

func TestInputsAreNotModified(t *testing.T) {
	migs := []Migration{m(2), m(1)}
	applied := []int{1}
	var r recorder
	r.run(migs, applied)
	if migs[0].Version != 2 || !reflect.DeepEqual(applied, []int{1}) {
		t.Fatalf("inputs changed: %v %v", migs, applied)
	}
}
