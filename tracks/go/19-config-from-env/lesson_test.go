package lesson

import (
	"errors"
	"reflect"
	"testing"
)

var schema = []Field{
	{Name: "port", Env: "PORT", Type: "port", Default: 8080},
	{Name: "db", Env: "DATABASE_URL", Type: "string", Required: true},
	{Name: "debug", Env: "DEBUG", Type: "bool", Default: false},
	{Name: "workers", Env: "WORKERS", Type: "int"},
	{Name: "hosts", Env: "ALLOWED_HOSTS", Type: "list"},
}

func problems(t *testing.T, env map[string]string) map[string]string {
	t.Helper()
	_, err := LoadConfig(env, schema)
	var ce *ConfigError
	if !errors.As(err, &ce) {
		t.Fatalf("expected *ConfigError, got %v", err)
	}
	return ce.Problems
}

func TestDefaultsAndParsing(t *testing.T) {
	cfg, err := LoadConfig(map[string]string{"DATABASE_URL": "postgres://x", "DEBUG": "Yes", "WORKERS": "-2", "ALLOWED_HOSTS": " a.com, ,b.com "}, schema)
	want := map[string]any{"port": 8080, "db": "postgres://x", "debug": true, "workers": -2, "hosts": []string{"a.com", "b.com"}}
	if err != nil || !reflect.DeepEqual(cfg, want) {
		t.Fatalf("cfg=%v err=%v", cfg, err)
	}
}

func TestOptionalWithoutDefaultIsLeftOut(t *testing.T) {
	cfg, _ := LoadConfig(map[string]string{"DATABASE_URL": "x"}, schema)
	if _, ok := cfg["workers"]; ok {
		t.Fatal("workers should be absent")
	}
	if _, ok := cfg["hosts"]; ok {
		t.Fatal("hosts should be absent")
	}
}

func TestEveryProblemIsReported(t *testing.T) {
	got := problems(t, map[string]string{"PORT": "99999", "DEBUG": "maybe", "WORKERS": "1.5"})
	want := map[string]string{"DATABASE_URL": "missing", "PORT": "invalid", "DEBUG": "invalid", "WORKERS": "invalid"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %v", got)
	}
}

func TestEmptyStringCountsAsMissing(t *testing.T) {
	if got := problems(t, map[string]string{"DATABASE_URL": ""}); !reflect.DeepEqual(got, map[string]string{"DATABASE_URL": "missing"}) {
		t.Fatalf("got %v", got)
	}
	cfg, _ := LoadConfig(map[string]string{"DATABASE_URL": "x", "PORT": ""}, schema)
	if cfg["port"] != 8080 {
		t.Fatalf("port=%v", cfg["port"])
	}
}

func TestInvalidBeatsDefault(t *testing.T) {
	got := problems(t, map[string]string{"DATABASE_URL": "x", "PORT": "abc"})
	if !reflect.DeepEqual(got, map[string]string{"PORT": "invalid"}) {
		t.Fatalf("got %v", got)
	}
}

func TestPortBounds(t *testing.T) {
	for _, bad := range []string{"0", "65536", "-1", "8o80"} {
		got := problems(t, map[string]string{"DATABASE_URL": "x", "PORT": bad})
		if !reflect.DeepEqual(got, map[string]string{"PORT": "invalid"}) {
			t.Fatalf("%s: got %v", bad, got)
		}
	}
	cfg, _ := LoadConfig(map[string]string{"DATABASE_URL": "x", "PORT": "65535"}, schema)
	if cfg["port"] != 65535 {
		t.Fatalf("port=%v", cfg["port"])
	}
}

func TestBoolSpellings(t *testing.T) {
	for raw, want := range map[string]bool{"true": true, "0": false, "NO": false, "1": true} {
		cfg, err := LoadConfig(map[string]string{"DATABASE_URL": "x", "DEBUG": raw}, schema)
		if err != nil || cfg["debug"] != want {
			t.Fatalf("%s: cfg=%v err=%v", raw, cfg, err)
		}
	}
}
