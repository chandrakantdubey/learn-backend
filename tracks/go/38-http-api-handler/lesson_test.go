package lesson

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"
)

type M = map[string]any

func do(t *testing.T, h http.Handler, method, path, contentType, body string) (*httptest.ResponseRecorder, M) {
	t.Helper()
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if ct := rec.Header().Get("Content-Type"); ct != "application/json" {
		t.Fatalf("%s %s: Content-Type %q", method, path, ct)
	}
	var out M
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatalf("%s %s: body is not a JSON object: %q", method, path, rec.Body.String())
	}
	return rec, out
}

func post(t *testing.T, h http.Handler, body string) (*httptest.ResponseRecorder, M) {
	return do(t, h, "POST", "/notes", "application/json", body)
}

func TestCreateAndFetch(t *testing.T) {
	h := NewHandler()
	rec, n := post(t, h, `{"title":"  Hello ","body":"world"}`)
	if rec.Code != 201 || !reflect.DeepEqual(n, M{"id": "1", "title": "Hello", "body": "world"}) || rec.Header().Get("Location") != "/notes/1" {
		t.Fatalf("code=%d n=%v loc=%q", rec.Code, n, rec.Header().Get("Location"))
	}
	rec, got := do(t, h, "GET", "/notes/1", "", "")
	if rec.Code != 200 || !reflect.DeepEqual(got, n) {
		t.Fatalf("code=%d got=%v", rec.Code, got)
	}
}

func TestListInCreationOrderAndEmptyListIsAnArray(t *testing.T) {
	h := NewHandler()
	_, empty := do(t, h, "GET", "/notes", "", "")
	if items, ok := empty["items"].([]any); !ok || len(items) != 0 {
		t.Fatalf("empty=%v", empty)
	}
	post(t, h, `{"title":"a"}`)
	post(t, h, `{"title":"b"}`)
	_, data := do(t, h, "GET", "/notes", "", "")
	items := data["items"].([]any)
	if len(items) != 2 || items[0].(M)["title"] != "a" || items[1].(M)["id"] != "2" || items[0].(M)["body"] != "" {
		t.Fatalf("items=%v", items)
	}
}

func TestMediaType(t *testing.T) {
	h := NewHandler()
	rec, err := do(t, h, "POST", "/notes", "text/plain", `{"title":"a"}`)
	if rec.Code != 415 || !reflect.DeepEqual(err, M{"error": M{"code": "unsupported_media_type"}}) {
		t.Fatalf("code=%d err=%v", rec.Code, err)
	}
	if rec, _ := do(t, h, "POST", "/notes", "application/json; charset=utf-8", `{"title":"a"}`); rec.Code != 201 {
		t.Fatalf("code=%d", rec.Code)
	}
}

func TestPayloadLimit(t *testing.T) {
	rec, err := post(t, NewHandler(), `{"title":"`+strings.Repeat("x", 5000)+`"}`)
	if rec.Code != 413 || err["error"].(M)["code"] != "payload_too_large" {
		t.Fatalf("code=%d err=%v", rec.Code, err)
	}
}

func TestInvalidJSON(t *testing.T) {
	for _, raw := range []string{`{nope`, `[1,2]`, `"text"`, ``, `null`} {
		rec, err := post(t, NewHandler(), raw)
		if rec.Code != 400 || !reflect.DeepEqual(err, M{"error": M{"code": "invalid_json"}}) {
			t.Fatalf("%q: code=%d err=%v", raw, rec.Code, err)
		}
	}
}

func TestValidation(t *testing.T) {
	cases := []struct {
		body    string
		details M
	}{
		{`{}`, M{"title": "required"}},
		{`{"title":"   "}`, M{"title": "required"}},
		{`{"title":5}`, M{"title": "invalid"}},
		{`{"title":"` + strings.Repeat("x", 101) + `"}`, M{"title": "too_long"}},
		{`{"title":"ok","body":1}`, M{"body": "invalid"}},
		{`{"title":"ok","body":"` + strings.Repeat("y", 1001) + `"}`, M{"body": "too_long"}},
		{`{"body":1}`, M{"title": "required", "body": "invalid"}},
	}
	h := NewHandler()
	for _, c := range cases {
		rec, err := post(t, h, c.body)
		want := M{"error": M{"code": "validation_failed", "details": c.details}}
		if rec.Code != 422 || !reflect.DeepEqual(err, want) {
			t.Fatalf("%.40s: code=%d err=%v", c.body, rec.Code, err)
		}
	}
	if _, data := do(t, h, "GET", "/notes", "", ""); len(data["items"].([]any)) != 0 {
		t.Fatal("invalid notes must not be stored")
	}
}

func TestNotFound(t *testing.T) {
	h := NewHandler()
	for _, path := range []string{"/nope", "/notes/99", "/notes/1/extra", "/notes/abc"} {
		rec, err := do(t, h, "GET", path, "", "")
		if rec.Code != 404 || !reflect.DeepEqual(err, M{"error": M{"code": "not_found"}}) {
			t.Fatalf("%s: code=%d err=%v", path, rec.Code, err)
		}
	}
}

func TestMethodNotAllowed(t *testing.T) {
	h := NewHandler()
	rec, err := do(t, h, "DELETE", "/notes", "", "")
	if rec.Code != 405 || rec.Header().Get("Allow") != "GET, POST" || err["error"].(M)["code"] != "method_not_allowed" {
		t.Fatalf("code=%d allow=%q", rec.Code, rec.Header().Get("Allow"))
	}
	post(t, h, `{"title":"a"}`)
	rec, _ = do(t, h, "PUT", "/notes/1", "application/json", `{"title":"b"}`)
	if rec.Code != 405 || rec.Header().Get("Allow") != "GET" {
		t.Fatalf("code=%d allow=%q", rec.Code, rec.Header().Get("Allow"))
	}
}
