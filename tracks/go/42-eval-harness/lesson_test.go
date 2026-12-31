package lesson

import (
	"errors"
	"reflect"
	"testing"
)

var answers = map[string]string{
	"capital": "The capital of France is Paris.",
	"sum":     " 4 ",
	"json":    `{"user":{"tags":["a","b"],"age":30}}`,
	"bad":     "not json",
}

func system(input string) (string, error) {
	if input == "explode" {
		return "", errors.New("upstream 500")
	}
	return answers[input], nil
}

func TestAllScorers(t *testing.T) {
	report := RunEvals([]Case{
		{"exact", "sum", Expect{Type: "exact", Value: "4"}},
		{"contains", "capital", Expect{Type: "contains", Value: "PARIS"}},
		{"contains-all", "capital", Expect{Type: "contains", Value: []string{"france", "paris"}}},
		{"contains-missing", "capital", Expect{Type: "contains", Value: []string{"paris", "berlin"}}},
		{"regex", "sum", Expect{Type: "regex", Value: `^\s*\d\s*$`}},
		{"json", "json", Expect{Type: "json", Path: "user.tags.1", Value: "b"}},
		{"json-object", "json", Expect{Type: "json", Path: "user", Value: map[string]any{"tags": []any{"a", "b"}, "age": float64(30)}}},
		{"json-missing", "json", Expect{Type: "json", Path: "user.email", Value: "x"}},
		{"json-invalid", "bad", Expect{Type: "json", Path: "a", Value: float64(1)}},
	}, system)
	want := map[string]bool{"exact": true, "contains": true, "contains-all": true, "contains-missing": false, "regex": true,
		"json": true, "json-object": true, "json-missing": false, "json-invalid": false}
	for _, r := range report.Results {
		if r.Pass != want[r.ID] {
			t.Fatalf("%s: pass=%v", r.ID, r.Pass)
		}
	}
	if report.Total != 9 || report.Passed != 6 || report.Failed != 3 || report.PassRate != 6.0/9.0 {
		t.Fatalf("report=%+v", report)
	}
}

func TestErrorsFailTheCaseButNotTheRun(t *testing.T) {
	report := RunEvals([]Case{
		{"a", "explode", Expect{Type: "exact", Value: "x"}},
		{"b", "sum", Expect{Type: "exact", Value: "4"}},
		{"c", "sum", Expect{Type: "telepathy", Value: "4"}},
	}, system)
	if r := report.Results[0]; r.Pass || r.Error != "upstream 500" {
		t.Fatalf("a=%+v", r)
	}
	if !report.Results[1].Pass {
		t.Fatal("b should pass")
	}
	if r := report.Results[2]; r.Pass || r.Error != "unknown expectation" {
		t.Fatalf("c=%+v", r)
	}
}

func TestOrderAndEmpty(t *testing.T) {
	var order []string
	RunEvals([]Case{{"c1", "1", Expect{Type: "exact", Value: "1"}}, {"c2", "2", Expect{Type: "exact", Value: "2"}}},
		func(in string) (string, error) { order = append(order, in); return in, nil })
	if !reflect.DeepEqual(order, []string{"1", "2"}) {
		t.Fatalf("order=%v", order)
	}
	empty := RunEvals(nil, system)
	if empty.Total != 0 || empty.PassRate != 0 || empty.Results == nil {
		t.Fatalf("empty=%+v", empty)
	}
}

func run(ids []string, pass []bool) Report {
	r := Report{Total: len(ids), Results: []CaseResult{}}
	for i, id := range ids {
		r.Results = append(r.Results, CaseResult{ID: id, Pass: pass[i]})
		if pass[i] {
			r.Passed++
		}
	}
	r.Failed = r.Total - r.Passed
	if r.Total > 0 {
		r.PassRate = float64(r.Passed) / float64(r.Total)
	}
	return r
}

func TestCompareRuns(t *testing.T) {
	baseline := run([]string{"a", "b", "c", "gone"}, []bool{true, false, true, true})
	current := run([]string{"a", "b", "c", "fresh"}, []bool{false, true, true, false})
	want := Comparison{Regressions: []string{"a"}, Fixes: []string{"b"}, Added: []string{"fresh"}, Removed: []string{"gone"}}
	if got := CompareRuns(baseline, current); !reflect.DeepEqual(got, want) {
		t.Fatalf("got %+v", got)
	}
	same := CompareRuns(baseline, baseline)
	if same.Regressions == nil || same.Fixes == nil || same.Added == nil || same.Removed == nil {
		t.Fatal("slices must be non-nil")
	}
}

func TestGate(t *testing.T) {
	baseline := run([]string{"a", "b"}, []bool{true, true})
	worse := run([]string{"a", "b"}, []bool{false, true})
	ok, reasons := Gate(worse, &baseline, 0.9, 0)
	if ok || !reflect.DeepEqual(reasons, []string{"pass rate 0.5 is below 0.9", "regressions: a"}) {
		t.Fatalf("ok=%v reasons=%v", ok, reasons)
	}
	if ok, reasons := Gate(worse, &baseline, 0.5, 1); !ok || reasons == nil || len(reasons) != 0 {
		t.Fatalf("ok=%v reasons=%#v", ok, reasons)
	}
	if ok, _ := Gate(worse, nil, 0.4, 0); !ok {
		t.Fatal("no baseline: only the pass rate counts")
	}
	if ok, _ := Gate(run([]string{"a"}, []bool{true}), &baseline, 0.9, 0); !ok {
		t.Fatal("removed cases are not regressions")
	}
}
