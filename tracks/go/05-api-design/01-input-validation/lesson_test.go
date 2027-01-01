package lesson

import (
	"reflect"
	"testing"
)

func ptr(i int) *int { return &i }

var schema = map[string]Rule{
	"name":  {Type: "string", Required: true, MinLength: ptr(2), MaxLength: ptr(5)},
	"age":   {Type: "int", Min: ptr(0), Max: ptr(120)},
	"admin": {Type: "bool", Default: false},
}

func errorsOf(data map[string]any) map[string]string { return Validate(schema, data).Errors }

func TestValidInputIsCleaned(t *testing.T) {
	got := Validate(schema, map[string]any{"name": "  Ann ", "age": 30, "extra": "dropped"})
	want := map[string]any{"name": "Ann", "age": 30, "admin": false}
	if !got.OK || !reflect.DeepEqual(got.Value, want) || len(got.Errors) != 0 {
		t.Fatalf("got %+v", got)
	}
}

func TestOptionalMissingIsLeftOut(t *testing.T) {
	got := Validate(schema, map[string]any{"name": "Bob"})
	if _, ok := got.Value["age"]; ok {
		t.Fatalf("age should be absent: %+v", got.Value)
	}
}

func TestAllErrorsReportedTogether(t *testing.T) {
	got := Validate(schema, map[string]any{"age": 200, "admin": "yes"})
	want := map[string]string{"name": "required", "age": "max", "admin": "type"}
	if got.OK || !reflect.DeepEqual(got.Errors, want) {
		t.Fatalf("got %+v", got)
	}
	if got.Value == nil || len(got.Value) != 0 {
		t.Fatalf("value should be an empty map, got %#v", got.Value)
	}
}

func TestStringLimitsAfterTrimCountingRunes(t *testing.T) {
	if got := errorsOf(map[string]any{"name": " a "}); !reflect.DeepEqual(got, map[string]string{"name": "min_length"}) {
		t.Fatalf("got %v", got)
	}
	if got := errorsOf(map[string]any{"name": "abcdef"}); !reflect.DeepEqual(got, map[string]string{"name": "max_length"}) {
		t.Fatalf("got %v", got)
	}
	if got := errorsOf(map[string]any{"name": "héllo"}); len(got) != 0 {
		t.Fatalf("5 runes must pass: %v", got)
	}
}

func TestWrongTypes(t *testing.T) {
	if got := errorsOf(map[string]any{"name": 5}); !reflect.DeepEqual(got, map[string]string{"name": "type"}) {
		t.Fatalf("got %v", got)
	}
	if got := errorsOf(map[string]any{"name": "Bob", "age": "3"}); !reflect.DeepEqual(got, map[string]string{"age": "type"}) {
		t.Fatalf("got %v", got)
	}
}

func TestNilCountsAsMissingAndMin(t *testing.T) {
	if got := errorsOf(map[string]any{"name": nil}); !reflect.DeepEqual(got, map[string]string{"name": "required"}) {
		t.Fatalf("got %v", got)
	}
	if got := errorsOf(map[string]any{"name": "Bob", "age": -1}); !reflect.DeepEqual(got, map[string]string{"age": "min"}) {
		t.Fatalf("got %v", got)
	}
}
