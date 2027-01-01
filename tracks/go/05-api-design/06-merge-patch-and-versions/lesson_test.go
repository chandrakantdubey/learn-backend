package lesson

import (
	"errors"
	"reflect"
	"testing"
)

type M = map[string]any

func TestRFC7396Example(t *testing.T) {
	target := M{"title": "Goodbye!", "author": M{"givenName": "John", "familyName": "Doe"}, "tags": []any{"example", "sample"}, "content": "This will be unchanged"}
	patch := M{"title": "Hello!", "phoneNumber": "+01-123-456-7890", "author": M{"familyName": nil}, "tags": []any{"example"}}
	want := M{"title": "Hello!", "author": M{"givenName": "John"}, "tags": []any{"example"}, "content": "This will be unchanged", "phoneNumber": "+01-123-456-7890"}
	if got := MergePatch(target, patch); !reflect.DeepEqual(got, want) {
		t.Fatalf("got %v", got)
	}
}

func TestNonObjectPatchReplaces(t *testing.T) {
	if got := MergePatch(M{"a": 1}, []any{1, 2}); !reflect.DeepEqual(got, []any{1, 2}) {
		t.Fatalf("got %v", got)
	}
	if got := MergePatch(M{"a": 1}, "x"); got != "x" {
		t.Fatalf("got %v", got)
	}
	if got := MergePatch(M{"a": "b"}, M{"a": nil}); !reflect.DeepEqual(got, M{}) {
		t.Fatalf("got %v", got)
	}
}

func TestObjectPatchOverNonObjectTarget(t *testing.T) {
	got := MergePatch("text", M{"a": M{"b": nil, "c": 1}})
	if !reflect.DeepEqual(got, M{"a": M{"c": 1}}) {
		t.Fatalf("got %v", got)
	}
}

func TestInputsAreNotMutated(t *testing.T) {
	target := M{"a": M{"b": 1}}
	patch := M{"a": M{"b": nil, "c": []any{1}}}
	MergePatch(target, patch)
	if !reflect.DeepEqual(target, M{"a": M{"b": 1}}) || !reflect.DeepEqual(patch, M{"a": M{"b": nil, "c": []any{1}}}) {
		t.Fatalf("mutated: target=%v patch=%v", target, patch)
	}
}

func TestResultDoesNotShareStateWithThePatch(t *testing.T) {
	patch := M{"inner": M{"x": 1}}
	result := MergePatch(M{}, patch).(M)
	result["inner"].(M)["x"] = 99
	if patch["inner"].(M)["x"] != 1 {
		t.Fatal("result aliases the patch")
	}
}

func TestApplyBumpsTheVersion(t *testing.T) {
	res := Resource{3, M{"name": "a", "x": 1}}
	out, err := ApplyPatch(res, M{"x": nil, "y": 2}, 3)
	if err != nil || out.Version != 4 || !reflect.DeepEqual(out.Data, M{"name": "a", "y": 2}) {
		t.Fatalf("out=%+v err=%v", out, err)
	}
	if res.Version != 3 || !reflect.DeepEqual(res.Data, M{"name": "a", "x": 1}) {
		t.Fatal("original resource changed")
	}
}

func TestStaleVersionConflicts(t *testing.T) {
	if _, err := ApplyPatch(Resource{3, M{}}, M{"a": 1}, 2); !errors.Is(err, ErrVersionConflict) {
		t.Fatalf("err=%v", err)
	}
}

func TestPatchMustBeAnObject(t *testing.T) {
	if _, err := ApplyPatch(Resource{1, M{}}, []any{1}, 1); !errors.Is(err, ErrNotObject) {
		t.Fatalf("err=%v", err)
	}
}
