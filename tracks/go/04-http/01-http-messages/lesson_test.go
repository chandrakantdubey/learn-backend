package lesson

import (
	"errors"
	"reflect"
	"testing"
)

var get = []byte("GET /users?role=admin&x=1&x=2 HTTP/1.1\r\nHost: example.com\r\nX-Tag: a\r\nx-tag: b\r\n\r\n")
var post = []byte("POST /u HTTP/1.1\r\nContent-Length: 5\r\n\r\nhello")

func TestGetRequest(t *testing.T) {
	r, err := ParseRequest(get)
	if err != nil || r == nil {
		t.Fatalf("r=%v err=%v", r, err)
	}
	if r.Method != "GET" || r.Target != "/users?role=admin&x=1&x=2" || r.Path != "/users" || r.Version != "HTTP/1.1" {
		t.Fatalf("request line wrong: %+v", r)
	}
	if !reflect.DeepEqual(r.Query, map[string]string{"role": "admin", "x": "1"}) {
		t.Fatalf("query=%v", r.Query)
	}
	if !reflect.DeepEqual(r.Headers, map[string]string{"host": "example.com", "x-tag": "a, b"}) {
		t.Fatalf("headers=%v", r.Headers)
	}
	if len(r.Body) != 0 || r.Consumed != len(get) {
		t.Fatalf("body=%q consumed=%d", r.Body, r.Consumed)
	}
}

func TestBodyByContentLength(t *testing.T) {
	r, _ := ParseRequest(post)
	if r == nil || string(r.Body) != "hello" || r.Consumed != len(post) {
		t.Fatalf("r=%+v", r)
	}
}

func TestIncompleteReturnsNilAtEveryCut(t *testing.T) {
	for cut := 0; cut < len(post); cut++ {
		r, err := ParseRequest(post[:cut])
		if r != nil || err != nil {
			t.Fatalf("cut %d: r=%v err=%v", cut, r, err)
		}
	}
}

func TestPipelinedRequestsUseConsumed(t *testing.T) {
	data := append(append([]byte{}, post...), get...)
	first, _ := ParseRequest(data)
	second, _ := ParseRequest(data[first.Consumed:])
	if first.Method != "POST" || second == nil || second.Method != "GET" {
		t.Fatalf("first=%+v second=%+v", first, second)
	}
}

func TestExtraBytesAreNotTheBody(t *testing.T) {
	r, _ := ParseRequest(append(append([]byte{}, post...), "EXTRA"...))
	if string(r.Body) != "hello" {
		t.Fatalf("body=%q", r.Body)
	}
}

func TestMalformedRequests(t *testing.T) {
	bad := []string{
		"GET /\r\n\r\n",
		"get / HTTP/1.1\r\n\r\n",
		"GET / HTTP/2\r\n\r\n",
		"GET / HTTP/1.1\r\nNoColon\r\n\r\n",
		"POST / HTTP/1.1\r\nContent-Length: abc\r\n\r\n",
		"POST / HTTP/1.1\r\nContent-Length: -1\r\n\r\n",
	}
	for _, raw := range bad {
		if r, err := ParseRequest([]byte(raw)); !errors.Is(err, ErrMalformed) || r != nil {
			t.Fatalf("%q: r=%v err=%v", raw, r, err)
		}
	}
}

func TestQueryBlankAndMissing(t *testing.T) {
	r, _ := ParseRequest([]byte("GET /p?a=&b HTTP/1.0\r\n\r\n"))
	if !reflect.DeepEqual(r.Query, map[string]string{"a": "", "b": ""}) {
		t.Fatalf("query=%v", r.Query)
	}
	r, _ = ParseRequest([]byte("GET /p HTTP/1.0\r\n\r\n"))
	if r.Query == nil || len(r.Query) != 0 {
		t.Fatalf("query=%#v", r.Query)
	}
}
