package lesson

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"reflect"
	"testing"
)

func leftovers(t *testing.T, dir string) []string {
	t.Helper()
	entries, _ := os.ReadDir(dir)
	var out []string
	for _, e := range entries {
		if e.Name() != "config.json" {
			out = append(out, e.Name())
		}
	}
	return out
}

func TestReadMissingFile(t *testing.T) {
	v := map[string]any{"default": true}
	found, err := ReadJSON(filepath.Join(t.TempDir(), "nope.json"), &v)
	if found || err != nil || v["default"] != true {
		t.Fatalf("found=%v err=%v v=%v", found, err, v)
	}
}

func TestReadInvalidJSONAndOtherErrorsAreReturned(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "config.json")
	os.WriteFile(path, []byte("{nope"), 0o600)
	var v any
	if _, err := ReadJSON(path, &v); err == nil {
		t.Fatal("invalid JSON must be an error")
	}
	if _, err := ReadJSON(dir, &v); err == nil {
		t.Fatal("reading a directory must be an error")
	}
}

func TestWriteThenReadRoundTrip(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "config.json")
	value := map[string]any{"b": []any{1.0, 2.0}, "a": "é"}
	if err := WriteJSONAtomic(path, value); err != nil {
		t.Fatal(err)
	}
	raw, _ := os.ReadFile(path)
	want, _ := json.MarshalIndent(value, "", "  ")
	if string(raw) != string(want)+"\n" {
		t.Fatalf("file=%q", raw)
	}
	var back map[string]any
	if found, err := ReadJSON(path, &back); !found || err != nil || !reflect.DeepEqual(back, value) {
		t.Fatalf("back=%v err=%v", back, err)
	}
	if l := leftovers(t, dir); len(l) != 0 {
		t.Fatalf("leftovers: %v", l)
	}
}

func TestFailureLeavesTheOriginalAndNoTempFiles(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "config.json")
	WriteJSONAtomic(path, map[string]int{"version": 1})
	if err := WriteJSONAtomic(path, map[string]any{"bad": func() {}}); err == nil {
		t.Fatal("unserializable value must fail")
	}
	var back map[string]int
	ReadJSON(path, &back)
	if back["version"] != 1 || len(leftovers(t, dir)) != 0 {
		t.Fatalf("back=%v leftovers=%v", back, leftovers(t, dir))
	}
}

func TestWriteIntoMissingDirectoryFailsCleanly(t *testing.T) {
	if err := WriteJSONAtomic(filepath.Join(t.TempDir(), "missing", "x.json"), 1); err == nil {
		t.Fatal("expected an error")
	}
}

func TestLockRunsAndRemoves(t *testing.T) {
	lock := filepath.Join(t.TempDir(), "job.lock")
	held := false
	err := WithFileLock(lock, func() error { _, e := os.Stat(lock); held = e == nil; return nil })
	if err != nil || !held {
		t.Fatalf("err=%v held=%v", err, held)
	}
	if _, e := os.Stat(lock); !errors.Is(e, os.ErrNotExist) {
		t.Fatal("lock must be removed")
	}
}

func TestLockIsRemovedOnErrorAndPanic(t *testing.T) {
	lock := filepath.Join(t.TempDir(), "job.lock")
	boom := errors.New("boom")
	if err := WithFileLock(lock, func() error { return boom }); !errors.Is(err, boom) {
		t.Fatalf("err=%v", err)
	}
	func() {
		defer func() { recover() }()
		WithFileLock(lock, func() error { panic("crash") })
	}()
	if _, e := os.Stat(lock); !errors.Is(e, os.ErrNotExist) {
		t.Fatal("lock must be removed after a panic")
	}
}

func TestExistingLockIsRefused(t *testing.T) {
	lock := filepath.Join(t.TempDir(), "job.lock")
	os.WriteFile(lock, nil, 0o600)
	ran := false
	if err := WithFileLock(lock, func() error { ran = true; return nil }); !errors.Is(err, ErrLocked) || ran {
		t.Fatalf("err=%v ran=%v", err, ran)
	}
	if _, e := os.Stat(lock); e != nil {
		t.Fatal("someone else's lock must be kept")
	}
}
