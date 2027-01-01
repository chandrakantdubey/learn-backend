package lesson

import (
	"errors"
	"io"
	"net/http/httptest"
	"strings"
	"testing"
)

type note struct {
	Title string `json:"title"`
}

func code(t *testing.T, contentType, body string, limit int64, unknownLength bool) (int, string) {
	t.Helper()
	req := httptest.NewRequest("POST", "/", strings.NewReader(body))
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	if unknownLength {
		req.ContentLength = -1
		req.Body = io.NopCloser(strings.NewReader(body))
	}
	var n note
	err := ReadJSONBody(httptest.NewRecorder(), req, limit, &n)
	if err == nil {
		return 0, n.Title
	}
	var he *HTTPError
	if !errors.As(err, &he) {
		t.Fatalf("expected *HTTPError, got %T %v", err, err)
	}
	return he.Status, he.Code
}

func TestValidBody(t *testing.T) {
	if s, title := code(t, "application/json", `{"title":"hé"}`, 100, false); s != 0 || title != "hé" {
		t.Fatalf("s=%d title=%q", s, title)
	}
	if s, title := code(t, "Application/JSON; charset=utf-8", `{"title":"x"}`, 100, true); s != 0 || title != "x" {
		t.Fatalf("s=%d title=%q", s, title)
	}
}

func TestMediaType(t *testing.T) {
	for _, ct := range []string{"", "text/plain", "application/jsonp", "multipart/form-data", ";;;"} {
		if s, c := code(t, ct, `{}`, 100, false); s != 415 || c != "unsupported_media_type" {
			t.Fatalf("%q: %d %s", ct, s, c)
		}
	}
}

func TestDeclaredLengthOverLimit(t *testing.T) {
	if s, c := code(t, "application/json", `{"title":"`+strings.Repeat("x", 200)+`"}`, 100, false); s != 413 || c != "payload_too_large" {
		t.Fatalf("%d %s", s, c)
	}
}

func TestStreamedBodyOverLimit(t *testing.T) {
	if s, c := code(t, "application/json", `{"title":"`+strings.Repeat("x", 200)+`"}`, 100, true); s != 413 || c != "payload_too_large" {
		t.Fatalf("%d %s", s, c)
	}
}

func TestExactlyAtTheLimit(t *testing.T) {
	body := `{"title":"` + strings.Repeat("x", 88) + `"}`
	if len(body) != 100 {
		t.Fatalf("fixture length %d", len(body))
	}
	if s, _ := code(t, "application/json", body, 100, true); s != 0 {
		t.Fatalf("status=%d", s)
	}
}

func TestEmptyAndInvalid(t *testing.T) {
	cases := map[string][2]any{
		"":               {400, "empty_body"},
		"  \n ":          {400, "empty_body"},
		`{nope`:          {400, "invalid_json"},
		`{"title":5}`:    {400, "invalid_json"},
		`{"title":"a"}x`: {400, "invalid_json"},
		`{} {}`:          {400, "invalid_json"},
	}
	for body, want := range cases {
		if s, c := code(t, "application/json", body, 100, false); s != want[0] || c != want[1] {
			t.Fatalf("%q: %d %s", body, s, c)
		}
	}
}
