package lesson

import (
	"reflect"
	"testing"
)

func build() *Router {
	r := NewRouter()
	r.Add("GET", "/users", "list")
	r.Add("POST", "/users", "create")
	r.Add("GET", "/users/me", "me")
	r.Add("GET", "/users/:id", "show")
	r.Add("GET", "/users/:id/posts/:post_id", "post")
	return r
}

func TestMatchAndParams(t *testing.T) {
	res := build().Resolve("GET", "/users/42/posts/7")
	want := Result{Status: 200, Handler: "post", Params: map[string]string{"id": "42", "post_id": "7"}}
	if !reflect.DeepEqual(res, want) {
		t.Fatalf("got %+v want %+v", res, want)
	}
}

func TestLiteralBeatsParam(t *testing.T) {
	if h := build().Resolve("GET", "/users/me").Handler; h != "me" {
		t.Fatalf("got %q", h)
	}
	if h := build().Resolve("GET", "/users/9").Handler; h != "show" {
		t.Fatalf("got %q", h)
	}
}

func TestNotFoundAndMethodNotAllowed(t *testing.T) {
	r := build()
	if got := r.Resolve("GET", "/nope"); got.Status != 404 {
		t.Fatalf("got %+v", got)
	}
	got := r.Resolve("DELETE", "/users")
	if got.Status != 405 || !reflect.DeepEqual(got.Allow, []string{"GET", "POST"}) {
		t.Fatalf("got %+v", got)
	}
	got = r.Resolve("POST", "/users/5")
	if got.Status != 405 || !reflect.DeepEqual(got.Allow, []string{"GET"}) {
		t.Fatalf("got %+v", got)
	}
}

func TestNormalization(t *testing.T) {
	r := build()
	if h := r.Resolve("get", "/users/").Handler; h != "list" {
		t.Fatalf("trailing slash: %q", h)
	}
	if h := r.Resolve("GET", "/users?page=2").Handler; h != "list" {
		t.Fatalf("query: %q", h)
	}
}

func TestPercentDecoding(t *testing.T) {
	got := build().Resolve("GET", "/users/a%20b").Params["id"]
	if got != "a b" {
		t.Fatalf("got %q", got)
	}
}

func TestParamNeedsASegment(t *testing.T) {
	if got := build().Resolve("GET", "/users//posts/1"); got.Status != 404 {
		t.Fatalf("got %+v", got)
	}
}
