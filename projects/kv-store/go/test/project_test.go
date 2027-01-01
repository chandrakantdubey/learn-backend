package kvstore

import (
	"bytes"
	"encoding/binary"
	"errors"
	"fmt"
	"hash/crc32"
	"os"
	"path/filepath"
	"reflect"
	"sort"
	"strings"
	"sync"
	"testing"
)

// record is an independent encoder for crafting files. A nil value is a tombstone.
func record(key string, value any) []byte {
	var v []byte
	vlen := int32(-1)
	switch x := value.(type) {
	case nil:
	case string:
		v, vlen = []byte(x), int32(len(x))
	case []byte:
		v, vlen = x, int32(len(x))
	}
	body := make([]byte, 8, 8+len(key)+len(v))
	binary.BigEndian.PutUint32(body, uint32(len(key)))
	binary.BigEndian.PutUint32(body[4:], uint32(vlen))
	body = append(append(body, key...), v...)
	out := make([]byte, 4, 4+len(body))
	binary.BigEndian.PutUint32(out, crc32.ChecksumIEEE(body))
	return append(out, body...)
}

func cat(parts ...[]byte) []byte { return bytes.Join(parts, nil) }

func eq(t *testing.T, got, want any, msg ...any) {
	t.Helper()
	if !reflect.DeepEqual(got, want) {
		t.Errorf("%s\n got: %#v\nwant: %#v", fmt.Sprint(msg...), got, want)
	}
}

// env owns a temporary directory and every store opened in it.
type env struct {
	t   *testing.T
	dir string
}

func newEnv(t *testing.T) *env {
	t.Helper()
	dir, err := os.MkdirTemp("", "kv-")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { os.RemoveAll(dir) })
	return &env{t: t, dir: dir}
}

// open opens a store and registers a Close for cleanup. Close may panic in the
// starter, which must not hide the real failure.
func (e *env) openIn(dir string, opts Options) *Store {
	e.t.Helper()
	s, err := Open(dir, opts)
	if err != nil {
		e.t.Fatalf("Open: %v", err)
	}
	e.t.Cleanup(func() {
		defer func() { _ = recover() }()
		s.Close()
	})
	return s
}

func (e *env) open() *Store { e.t.Helper(); return e.openIn(e.dir, Options{}) }

func (e *env) path(name string) string { return filepath.Join(e.dir, name) }

func (e *env) write(name string, data []byte) {
	e.t.Helper()
	if err := os.WriteFile(e.path(name), data, 0o644); err != nil {
		e.t.Fatal(err)
	}
}

func (e *env) read(name string) []byte {
	e.t.Helper()
	b, err := os.ReadFile(e.path(name))
	if err != nil {
		e.t.Fatal(err)
	}
	return b
}

func (e *env) size(name string) int64 {
	e.t.Helper()
	info, err := os.Stat(e.path(name))
	if err != nil {
		e.t.Fatal(err)
	}
	return info.Size()
}

func must(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}

func set(t *testing.T, s *Store, key, value string) {
	t.Helper()
	must(t, s.Set(key, []byte(value)))
}

// text returns the value as a string and whether the key exists.
func text(t *testing.T, s *Store, key string) (string, bool) {
	t.Helper()
	v, ok, err := s.Get(key)
	must(t, err)
	return string(v), ok
}

func wantText(t *testing.T, s *Store, key, want string) {
	t.Helper()
	got, ok := text(t, s, key)
	if !ok || got != want {
		t.Errorf("Get(%q) = %q, %v; want %q", key, got, ok, want)
	}
}

func del(t *testing.T, s *Store, key string) bool {
	t.Helper()
	ok, err := s.Delete(key)
	must(t, err)
	return ok
}

func TestSetGetOverwriteDelete(t *testing.T) {
	defer guard(t)
	s := newEnv(t).open()
	if _, ok := text(t, s, "a"); ok {
		t.Error("missing key found")
	}
	set(t, s, "a", "1")
	must(t, s.Set("b", []byte{0, 255, 10, 13}))
	wantText(t, s, "a", "1")
	v, _, _ := s.Get("b")
	eq(t, v, []byte{0, 255, 10, 13})
	set(t, s, "a", "two")
	wantText(t, s, "a", "two")
	eq(t, del(t, s, "a"), true)
	eq(t, del(t, s, "a"), false)
	if _, ok := text(t, s, "a"); ok {
		t.Error("deleted key found")
	}
	eq(t, s.Keys(), []string{"b"})
	eq(t, s.Len(), 1)
	eq(t, s.Has("b"), true)
	eq(t, s.Has("a"), false)
}

func TestEmptyValuesAndUnicode(t *testing.T) {
	defer guard(t)
	s := newEnv(t).open()
	set(t, s, "empty", "")
	must(t, s.Set("nil-value", nil))
	set(t, s, "ключ-🔑", "значение ✓")
	v, ok, err := s.Get("empty")
	must(t, err)
	if !ok || len(v) != 0 {
		t.Errorf("empty value: %v %v", v, ok)
	}
	eq(t, s.Has("empty"), true)
	eq(t, s.Has("nil-value"), true)
	wantText(t, s, "ключ-🔑", "значение ✓")
}

func TestDataSurvivesCloseAndReopen(t *testing.T) {
	defer guard(t)
	e := newEnv(t)
	a := e.open()
	set(t, a, "x", "1")
	set(t, a, "y", "2")
	set(t, a, "x", "3")
	del(t, a, "y")
	set(t, a, "z", strings.Repeat("big", 10_000))
	must(t, a.Close())
	b := e.open()
	eq(t, b.Keys(), []string{"x", "z"})
	wantText(t, b, "x", "3")
	z, _ := text(t, b, "z")
	eq(t, len(z), 30_000)
	eq(t, b.Recovery(), Recovery{TruncatedBytes: 0})
}

func TestOnDiskFormat(t *testing.T) {
	defer guard(t)
	e := newEnv(t)
	s := e.open()
	set(t, s, "key", "value")
	del(t, s, "key")
	must(t, s.Close())
	want := cat(record("key", "value"), record("key", nil))
	if got := e.read("data.log"); !bytes.Equal(got, want) {
		t.Errorf("expected %x\n     got %x", want, got)
	}
}

func TestOpensALogWrittenByAnotherImplementation(t *testing.T) {
	defer guard(t)
	e := newEnv(t)
	e.write("data.log", cat(record("a", "1"), record("b", "two"), record("a", "uno"), record("b", nil)))
	s := e.open()
	eq(t, s.Keys(), []string{"a"})
	wantText(t, s, "a", "uno")
}

func TestRecoveryTornFinalRecord(t *testing.T) {
	defer guard(t)
	e := newEnv(t)
	good := cat(record("a", "1"), record("b", "2"))
	torn := record("c", "three")
	for _, cut := range []int{1, 5, 12, len(torn) - 1} {
		e.write("data.log", cat(good, torn[:cut]))
		s := e.open()
		eq(t, s.Keys(), []string{"a", "b"}, "cut ", cut)
		eq(t, s.Recovery(), Recovery{TruncatedBytes: int64(cut)}, "cut ", cut)
		eq(t, e.size("data.log"), int64(len(good)), "cut ", cut)
		set(t, s, "d", "4")
		must(t, s.Close())
		again := e.open()
		eq(t, again.Keys(), []string{"a", "b", "d"}, "cut ", cut, " after a new write")
		eq(t, again.Recovery(), Recovery{TruncatedBytes: 0}, "cut ", cut)
		must(t, again.Close())
	}
}

func TestRecoveryCorruptedRecordStopsTheScan(t *testing.T) {
	defer guard(t)
	e := newEnv(t)
	r1, r2, r3 := record("a", "1"), record("b", "2"), record("c", "3")
	bad := append([]byte(nil), r2...)
	bad[len(bad)-1] ^= 0xff // flip the bits of the last value byte
	e.write("data.log", cat(r1, bad, r3))
	s := e.open()
	eq(t, s.Keys(), []string{"a"})
	eq(t, s.Recovery().TruncatedBytes, int64(len(r2)+len(r3)))
}

func TestRecoveryGarbageLengthsDoNotCauseHugeAllocations(t *testing.T) {
	defer guard(t)
	e := newEnv(t)
	e.write("data.log", cat(record("a", "1"), bytes.Repeat([]byte{0xff}, 40)))
	s := e.open()
	eq(t, s.Keys(), []string{"a"})
	eq(t, s.Recovery().TruncatedBytes, int64(40))
}

func TestParallelWritesAreSerializedAndAllPersisted(t *testing.T) {
	defer guard(t)
	e := newEnv(t)
	s := e.open()
	var wg sync.WaitGroup
	errs := make(chan error, 50)
	for j := 0; j < 50; j++ {
		wg.Add(1)
		go func(j int) {
			defer wg.Done()
			for round := 0; round < 4; round++ { // the last write of each key wins
				if err := s.Set(fmt.Sprintf("k%d", j), []byte(fmt.Sprintf("v%d", j+50*round))); err != nil {
					errs <- err
					return
				}
			}
		}(j)
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		t.Fatal(err)
	}
	check := func(s *Store) {
		for j := 0; j < 50; j++ {
			wantText(t, s, fmt.Sprintf("k%d", j), fmt.Sprintf("v%d", j+150))
		}
	}
	check(s)
	must(t, s.Close())
	reopened := e.open()
	eq(t, reopened.Len(), 50)
	eq(t, reopened.Recovery().TruncatedBytes, int64(0))
	check(reopened)
}

func TestStatsAndCompaction(t *testing.T) {
	defer guard(t)
	e := newEnv(t)
	s := e.open()
	pad := func(v string) string { return v + strings.Repeat("x", 100-len(v)) }
	for i := 0; i < 20; i++ {
		set(t, s, "hot", pad(fmt.Sprintf("value-%d", i)))
	}
	set(t, s, "cold", "stays")
	set(t, s, "gone", "x")
	del(t, s, "gone")
	before := s.Stats()
	eq(t, before.LiveKeys, 2)
	if before.GarbageBytes <= 0 || before.GarbageBytes >= before.FileBytes {
		t.Errorf("unexpected garbage: %+v", before)
	}
	live := int64(len(record("hot", pad("value-19"))) + len(record("cold", "stays")))
	eq(t, before.FileBytes-before.GarbageBytes, live)

	must(t, s.Compact())
	after := s.Stats()
	eq(t, after.GarbageBytes, int64(0))
	eq(t, after.FileBytes, live)
	eq(t, e.size("data.log"), live)
	wantText(t, s, "hot", pad("value-19"))
	wantText(t, s, "cold", "stays")
	if _, ok := text(t, s, "gone"); ok {
		t.Error("deleted key came back")
	}
	entries, err := os.ReadDir(e.dir)
	must(t, err)
	names := []string{}
	for _, en := range entries {
		names = append(names, en.Name())
	}
	sort.Strings(names)
	eq(t, names, []string{"data.log"})
}

func TestStoreKeepsWorkingAfterCompactionAndSurvivesReopen(t *testing.T) {
	defer guard(t)
	e := newEnv(t)
	s := e.open()
	set(t, s, "a", "1")
	set(t, s, "a", "2")
	must(t, s.Compact())
	set(t, s, "b", "3")
	del(t, s, "a")
	must(t, s.Close())
	reopened := e.open()
	eq(t, reopened.Keys(), []string{"b"})
	wantText(t, reopened, "b", "3")
}

func TestCompactionConcurrentWithWritesLosesNothing(t *testing.T) {
	defer guard(t)
	s := newEnv(t).open()
	var wg sync.WaitGroup
	errs := make(chan error, 64)
	for i := 0; i < 30; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			if err := s.Set(fmt.Sprintf("k%d", i), []byte(fmt.Sprintf("v%d", i))); err != nil {
				errs <- err
			}
		}(i)
		if i%10 == 5 {
			wg.Add(1)
			go func() {
				defer wg.Done()
				if err := s.Compact(); err != nil {
					errs <- err
				}
			}()
		}
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		t.Fatal(err)
	}
	for i := 0; i < 30; i++ {
		wantText(t, s, fmt.Sprintf("k%d", i), fmt.Sprintf("v%d", i))
	}
}

func TestLeftoverCompactFileIsIgnoredAndRemoved(t *testing.T) {
	defer guard(t)
	e := newEnv(t)
	e.write("data.log", record("a", "1"))
	e.write("data.log.compact", record("zzz", "half-written"))
	s := e.open()
	eq(t, s.Keys(), []string{"a"})
	if _, err := os.Stat(e.path("data.log.compact")); !os.IsNotExist(err) {
		t.Errorf("data.log.compact still exists (%v)", err)
	}
}

func TestInputValidationAndClosedStores(t *testing.T) {
	defer guard(t)
	e := newEnv(t)
	s := e.open()
	for name, err := range map[string]error{
		"empty key":     s.Set("", []byte("x")),
		"key too long":  s.Set(strings.Repeat("k", 1025), []byte("x")),
		"multibyte key": s.Set(strings.Repeat("é", 513), []byte("x")), // 1026 bytes
	} {
		if !errors.Is(err, ErrInvalidKey) {
			t.Errorf("%s: want ErrInvalidKey, got %v", name, err)
		}
	}
	if err := s.Set("k", make([]byte, MaxValueBytes+1)); !errors.Is(err, ErrValueTooLarge) {
		t.Errorf("large value: want ErrValueTooLarge, got %v", err)
	}
	if _, err := s.Delete(""); !errors.Is(err, ErrInvalidKey) {
		t.Errorf("Delete(\"\"): want ErrInvalidKey, got %v", err)
	}
	eq(t, s.Stats().FileBytes, int64(0), "rejected writes must not touch the file")
	set(t, s, strings.Repeat("k", 1024), "ok")
	must(t, s.Close())
	must(t, s.Close())
	if err := s.Set("a", []byte("b")); !errors.Is(err, ErrClosed) {
		t.Errorf("Set on closed: %v", err)
	}
	if _, _, err := s.Get("a"); !errors.Is(err, ErrClosed) {
		t.Errorf("Get on closed: %v", err)
	}
	if _, err := s.Delete("a"); !errors.Is(err, ErrClosed) {
		t.Errorf("Delete on closed: %v", err)
	}
	if err := s.Compact(); !errors.Is(err, ErrClosed) {
		t.Errorf("Compact on closed: %v", err)
	}
	eq(t, ErrClosed.Error(), "store is closed")
}

func TestSyncWritesModeBehavesTheSame(t *testing.T) {
	defer guard(t)
	e := newEnv(t)
	s := e.openIn(e.dir, Options{SyncWrites: true})
	set(t, s, "a", "1")
	must(t, s.Close())
	reopened := e.open()
	wantText(t, reopened, "a", "1")
}

func TestCreatesMissingDirectories(t *testing.T) {
	defer guard(t)
	e := newEnv(t)
	dir := filepath.Join(e.dir, "nested", "deeper")
	s := e.openIn(dir, Options{})
	set(t, s, "a", "1")
	if _, err := os.Stat(filepath.Join(dir, "data.log")); err != nil {
		t.Error(err)
	}
}
