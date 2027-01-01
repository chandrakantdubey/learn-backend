package lesson

import (
	"errors"
	"reflect"
	"testing"
)

type signup struct {
	Email string `json:"email"`
	Age   int    `json:"age"`
}

func TestDecodeStrictAcceptsValidInput(t *testing.T) {
	var s signup
	if err := DecodeStrict([]byte(` {"email":"a@x.com","age":30} `+"\n"), &s); err != nil || s != (signup{"a@x.com", 30}) {
		t.Fatalf("s=%+v err=%v", s, err)
	}
}

func TestDecodeStrictRejectsUnknownFields(t *testing.T) {
	var s signup
	if err := DecodeStrict([]byte(`{"emial":"a@x.com"}`), &s); err == nil {
		t.Fatal("typo'd field must be rejected")
	}
}

func TestDecodeStrictRejectsTrailingData(t *testing.T) {
	var s signup
	for _, in := range []string{`{"email":"a"}{"email":"b"}`, `{"email":"a"} x`, `{"age":1}]`} {
		if err := DecodeStrict([]byte(in), &s); !errors.Is(err, ErrTrailingData) {
			t.Fatalf("%q: err=%v", in, err)
		}
	}
}

func TestDecodeStrictRejectsNullAndBadJSON(t *testing.T) {
	var s signup
	if err := DecodeStrict([]byte(" null "), &s); !errors.Is(err, ErrNull) {
		t.Fatalf("err=%v", err)
	}
	for _, in := range []string{``, `{`, `{"age":"30"}`, `{'email':1}`} {
		if err := DecodeStrict([]byte(in), &s); err == nil {
			t.Fatalf("%q must fail", in)
		}
	}
}

func TestDecodeObject(t *testing.T) {
	obj, err := DecodeObject([]byte(`{"a":[1,"x"]}`))
	if err != nil || !reflect.DeepEqual(obj, map[string]any{"a": []any{float64(1), "x"}}) {
		t.Fatalf("obj=%v err=%v", obj, err)
	}
	for _, in := range []string{`[1]`, `"x"`, `3`, `null`} {
		if _, err := DecodeObject([]byte(in)); !errors.Is(err, ErrNotObject) {
			t.Fatalf("%q: err=%v", in, err)
		}
	}
	if _, err := DecodeObject([]byte(`{} {}`)); !errors.Is(err, ErrTrailingData) {
		t.Fatalf("err=%v", err)
	}
}

func TestCanonicalSortsKeysAndDoesNotEscapeHTML(t *testing.T) {
	got, err := Canonical(map[string]any{"b": 1, "a": map[string]any{"z": "<tag> & co", "y": nil}})
	if err != nil || string(got) != `{"a":{"y":null,"z":"<tag> & co"},"b":1}` {
		t.Fatalf("got %s err=%v", got, err)
	}
	type pair struct {
		Z int `json:"z"`
		A int `json:"a"`
	}
	got, _ = Canonical(pair{1, 2})
	if string(got) != `{"z":1,"a":2}` {
		t.Fatalf("struct order must be kept: %s", got)
	}
	if _, err := Canonical(map[string]any{"f": func() {}}); err == nil {
		t.Fatal("unsupported values must return an error")
	}
}
