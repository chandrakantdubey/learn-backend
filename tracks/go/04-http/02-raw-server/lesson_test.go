package lesson

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strconv"
	"testing"
)

func call(t *testing.T, srv *httptest.Server, method, path string) (*http.Response, []byte) {
	t.Helper()
	req, _ := http.NewRequest(method, srv.URL+path, nil)
	res, err := srv.Client().Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	body, _ := io.ReadAll(res.Body)
	return res, body
}

func decode(t *testing.T, body []byte) map[string]any {
	t.Helper()
	var m map[string]any
	if err := json.Unmarshal(body, &m); err != nil {
		t.Fatalf("not JSON: %q", body)
	}
	return m
}

func start(t *testing.T) *httptest.Server {
	t.Helper()
	srv := httptest.NewServer(NewServer())
	t.Cleanup(srv.Close)
	return srv
}

func TestHealth(t *testing.T) {
	srv := start(t)
	res, body := call(t, srv, "GET", "/health")
	if res.StatusCode != 200 || !reflect.DeepEqual(decode(t, body), map[string]any{"status": "ok"}) {
		t.Fatalf("status=%d body=%s", res.StatusCode, body)
	}
	if res.Header.Get("Content-Type") != "application/json" || res.Header.Get("Content-Length") != strconv.Itoa(len(body)) {
		t.Fatalf("headers=%v", res.Header)
	}
}

func TestHeadHasHeadersButNoBody(t *testing.T) {
	srv := start(t)
	get, _ := call(t, srv, "GET", "/health")
	head, body := call(t, srv, "HEAD", "/health")
	if head.StatusCode != 200 || len(body) != 0 || head.Header.Get("Content-Length") != get.Header.Get("Content-Length") {
		t.Fatalf("status=%d len=%d headers=%v", head.StatusCode, len(body), head.Header)
	}
}

func TestEcho(t *testing.T) {
	srv := start(t)
	res, body := call(t, srv, "GET", "/echo?msg=hi%20there&x=1")
	if res.StatusCode != 200 || !reflect.DeepEqual(decode(t, body), map[string]any{"msg": "hi there"}) {
		t.Fatalf("status=%d body=%s", res.StatusCode, body)
	}
	res, body = call(t, srv, "GET", "/echo?msg=")
	if res.StatusCode != 200 || decode(t, body)["msg"] != "" {
		t.Fatalf("empty msg is present: status=%d body=%s", res.StatusCode, body)
	}
}

func TestEchoRequiresMsg(t *testing.T) {
	res, body := call(t, start(t), "GET", "/echo")
	want := map[string]any{"error": map[string]any{"code": "missing_param", "message": "msg is required"}}
	if res.StatusCode != 400 || !reflect.DeepEqual(decode(t, body), want) {
		t.Fatalf("status=%d body=%s", res.StatusCode, body)
	}
}

func TestMethodNotAllowed(t *testing.T) {
	srv := start(t)
	for _, c := range []struct{ method, path, allow string }{{"POST", "/health", "GET, HEAD"}, {"DELETE", "/echo", "GET"}, {"PUT", "/health", "GET, HEAD"}} {
		res, body := call(t, srv, c.method, c.path)
		if res.StatusCode != 405 || res.Header.Get("Allow") != c.allow || decode(t, body)["error"].(map[string]any)["code"] != "method_not_allowed" {
			t.Fatalf("%s %s: status=%d allow=%q", c.method, c.path, res.StatusCode, res.Header.Get("Allow"))
		}
	}
}

func TestNotFound(t *testing.T) {
	srv := start(t)
	for _, path := range []string{"/", "/healthz", "/health/extra"} {
		res, body := call(t, srv, "GET", path)
		if res.StatusCode != 404 || res.Header.Get("Content-Type") != "application/json" || decode(t, body)["error"].(map[string]any)["code"] != "not_found" {
			t.Fatalf("%s: status=%d body=%s", path, res.StatusCode, body)
		}
	}
}
