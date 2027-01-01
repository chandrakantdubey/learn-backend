package lesson

import (
	"encoding/json"
	"reflect"
	"strings"
	"testing"
)

type M = map[string]any

func TestRedactSensitiveKeysAnyStyleAndDepth(t *testing.T) {
	data := M{
		"user": "ann", "Password": "hunter2", "api-key": "k",
		"nested":     M{"refresh_token": "r", "keep": 1, "list": []any{M{"Authorization": "x"}, "ok"}},
		"Set-Cookie": "sid=1",
	}
	want := M{
		"user": "ann", "Password": "[REDACTED]", "api-key": "[REDACTED]",
		"nested":     M{"refresh_token": "[REDACTED]", "keep": 1, "list": []any{M{"Authorization": "[REDACTED]"}, "ok"}},
		"Set-Cookie": "[REDACTED]",
	}
	if got := Redact(data); !reflect.DeepEqual(got, want) {
		t.Fatalf("got %v", got)
	}
}

func TestRedactDoesNotMutateInput(t *testing.T) {
	data := M{"password": "p", "a": M{"token": "t"}}
	Redact(data)
	if !reflect.DeepEqual(data, M{"password": "p", "a": M{"token": "t"}}) {
		t.Fatalf("mutated: %v", data)
	}
}

func TestRedactBearerTokensAndScalars(t *testing.T) {
	if got := Redact("header was Bearer abc.def.ghi ok"); got != "header was Bearer [REDACTED] ok" {
		t.Fatalf("got %v", got)
	}
	if got := Redact([]any{1, nil, true, 2.5}); !reflect.DeepEqual(got, []any{1, nil, true, 2.5}) {
		t.Fatalf("got %v", got)
	}
}

func newLogger(t *testing.T, level string, base M) (*Logger, *[]string) {
	t.Helper()
	var lines []string
	l, err := NewLogger(func(s string) { lines = append(lines, s) }, func() int64 { return 1700000000 }, level, base)
	if err != nil {
		t.Fatal(err)
	}
	return l, &lines
}

func decode(t *testing.T, line string) M {
	t.Helper()
	var m M
	if err := json.Unmarshal([]byte(line), &m); err != nil {
		t.Fatalf("not json: %q", line)
	}
	return m
}

func TestOneJSONLineWithStandardFields(t *testing.T) {
	l, lines := newLogger(t, "info", nil)
	if err := l.Log("info", "started", M{"port": 8080}); err != nil {
		t.Fatal(err)
	}
	if len(*lines) != 1 || strings.Contains((*lines)[0], "\n") {
		t.Fatalf("lines=%q", *lines)
	}
	if (*lines)[0] != `{"level":"info","msg":"started","port":8080,"ts":1700000000}` {
		t.Fatalf("line=%s", (*lines)[0])
	}
}

func TestLevelFilteringAndUnknownLevel(t *testing.T) {
	l, lines := newLogger(t, "warn", nil)
	for _, lv := range []string{"info", "debug", "warn", "error"} {
		l.Log(lv, "m", nil)
	}
	if len(*lines) != 2 || decode(t, (*lines)[0])["level"] != "warn" || decode(t, (*lines)[1])["level"] != "error" {
		t.Fatalf("lines=%q", *lines)
	}
	if err := l.Log("loud", "x", nil); err == nil {
		t.Fatal("unknown level must error")
	}
	if _, err := NewLogger(func(string) {}, func() int64 { return 0 }, "loud", nil); err == nil {
		t.Fatal("unknown logger level must error")
	}
}

func TestFieldsAreRedacted(t *testing.T) {
	l, lines := newLogger(t, "info", nil)
	l.Log("info", "login", M{"user": "ann", "password": "hunter2", "headers": M{"Authorization": "Bearer abc"}})
	rec := decode(t, (*lines)[0])
	if rec["password"] != "[REDACTED]" || !reflect.DeepEqual(rec["headers"], M{"Authorization": "[REDACTED]"}) || strings.Contains((*lines)[0], "hunter2") {
		t.Fatalf("rec=%v", rec)
	}
}

func TestChildAddsBaseFieldsAndEventsWin(t *testing.T) {
	l, lines := newLogger(t, "info", M{"service": "api"})
	child := l.Child(M{"request_id": "r1", "service": "api-v2"})
	child.Log("info", "hit", M{"extra": 1})
	l.Log("info", "plain", nil)
	first, second := decode(t, (*lines)[0]), decode(t, (*lines)[1])
	if first["service"] != "api-v2" || first["request_id"] != "r1" || first["extra"] != float64(1) {
		t.Fatalf("first=%v", first)
	}
	if second["service"] != "api" || second["request_id"] != nil {
		t.Fatalf("second=%v", second)
	}
}

func TestReservedFieldsCannotBeOverridden(t *testing.T) {
	l, lines := newLogger(t, "info", nil)
	l.Log("info", "real", M{"ts": 1, "level": "debug", "msg": "fake"})
	rec := decode(t, (*lines)[0])
	if rec["ts"] != float64(1700000000) || rec["level"] != "info" || rec["msg"] != "real" {
		t.Fatalf("rec=%v", rec)
	}
}
