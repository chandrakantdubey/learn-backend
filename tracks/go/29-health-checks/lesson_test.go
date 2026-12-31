package lesson

import (
	"errors"
	"reflect"
	"testing"
)

func ok() error { return nil }
func broken(msg string) func() error {
	return func() error { return errors.New(msg) }
}

func run(t *testing.T, checks []Check) Report {
	t.Helper()
	r, err := RunHealth(checks)
	if err != nil {
		t.Fatal(err)
	}
	return r
}

func TestAllUp(t *testing.T) {
	r := run(t, []Check{{Name: "db", Fn: ok}, {Name: "cache", Fn: ok, Optional: true}})
	want := Report{"ok", map[string]Result{"db": {"up", ""}, "cache": {"up", ""}}}
	if !reflect.DeepEqual(r, want) || HTTPStatus(r) != 200 {
		t.Fatalf("got %+v", r)
	}
}

func TestCriticalFailureIsDown(t *testing.T) {
	r := run(t, []Check{{Name: "db", Fn: broken("refused")}, {Name: "cache", Fn: ok}})
	if r.Status != "down" || r.Checks["db"] != (Result{"down", "refused"}) || HTTPStatus(r) != 503 {
		t.Fatalf("got %+v", r)
	}
}

func TestOptionalFailureIsDegradedButStillServes(t *testing.T) {
	r := run(t, []Check{{Name: "db", Fn: ok}, {Name: "recs", Fn: broken("slow"), Optional: true}})
	if r.Status != "degraded" || HTTPStatus(r) != 200 {
		t.Fatalf("got %+v", r)
	}
}

func TestCriticalBeatsOptional(t *testing.T) {
	r := run(t, []Check{{Name: "a", Fn: broken("x"), Optional: true}, {Name: "b", Fn: broken("y")}})
	if r.Status != "down" {
		t.Fatalf("got %+v", r)
	}
}

func TestEveryCheckRunsAfterAFailure(t *testing.T) {
	called := false
	run(t, []Check{{Name: "a", Fn: broken("x")}, {Name: "b", Fn: func() error { called = true; return nil }}})
	if !called {
		t.Fatal("later checks must still run")
	}
}

func TestEmptyDuplicatesAndLiveness(t *testing.T) {
	r := run(t, nil)
	if r.Status != "ok" || r.Checks == nil || len(r.Checks) != 0 {
		t.Fatalf("got %+v", r)
	}
	if _, err := RunHealth([]Check{{Name: "a", Fn: ok}, {Name: "a", Fn: ok}}); err == nil {
		t.Fatal("duplicate names must error")
	}
	if l := Liveness(); l.Status != "ok" || l.Checks == nil {
		t.Fatalf("liveness=%+v", l)
	}
}
