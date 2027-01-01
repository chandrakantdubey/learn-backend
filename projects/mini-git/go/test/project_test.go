package minigit

import (
	"bytes"
	"compress/zlib"
	"crypto/sha1"
	"encoding/hex"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"reflect"
	"regexp"
	"strings"
	"testing"
	"time"
)

var ada = Identity{Name: "Ada Lovelace", Email: "ada@example.com"}

// newRepo creates a repository in a temporary directory.
func newRepo(t *testing.T) (*Repo, string, string) {
	t.Helper()
	dir := t.TempDir()
	gitDir := filepath.Join(dir, "r.git")
	r, err := InitRepo(gitDir)
	if err != nil {
		t.Fatal(err)
	}
	return r, dir, gitDir
}

type mustFailure struct{ err error }

// must unwraps a (value, error) pair. Go cannot forward a multi-value call
// together with t, so it panics and guard turns the panic into a test failure.
func must[T any](v T, err error) T {
	if err != nil {
		panic(mustFailure{err})
	}
	return v
}

// guard is deferred at the top of every test. It reports must failures and
// panics from the code under test (such as the starter's TODO panics) as
// ordinary test failures, so one failing test never aborts the run.
func guard(t *testing.T) {
	if r := recover(); r != nil {
		if f, ok := r.(mustFailure); ok {
			t.Fatal(f.err)
		}
		t.Fatalf("panic: %v", r)
	}
}

// files turns a path-to-text map into WriteTree input.
func files(m map[string]string) map[string]File {
	out := map[string]File{}
	for p, c := range m {
		out[p] = File{Content: []byte(c)}
	}
	return out
}

func at(sec int64) time.Time { return time.Unix(sec, 0) }

func compress(t *testing.T, data []byte) []byte {
	t.Helper()
	var buf bytes.Buffer
	w := zlib.NewWriter(&buf)
	w.Write(data)
	w.Close()
	return buf.Bytes()
}

func readFile(t *testing.T, path string) string {
	t.Helper()
	return string(must(os.ReadFile(path)))
}

func objectPath(gitDir, sha string) string {
	return filepath.Join(gitDir, "objects", sha[:2], sha[2:])
}

func names(entries []TreeEntry) []string {
	var out []string
	for _, e := range entries {
		out = append(out, e.Name)
	}
	return out
}

func modeNames(entries []TreeEntry) [][2]string {
	var out [][2]string
	for _, e := range entries {
		out = append(out, [2]string{e.Mode, e.Name})
	}
	return out
}

func shas(commits []CommitInfo) []string {
	out := []string{}
	for _, c := range commits {
		out = append(out, c.SHA)
	}
	return out
}

func TestHashObjectMatchesKnownGitHashes(t *testing.T) {
	defer guard(t)
	cases := []struct {
		typ, content, want string
	}{
		{"blob", "hello\n", "ce013625030ba8dba906f756967f9e9ca394464a"},
		{"blob", "", "e69de29bb2d1d6434b8b29ae775ad8c2e48c5391"},
		{"tree", "", EmptyTree},
	}
	for _, c := range cases {
		if got := HashObject(c.typ, []byte(c.content)); got != c.want {
			t.Errorf("HashObject(%q, %q) = %s, want %s", c.typ, c.content, got, c.want)
		}
	}
	h := sha1.Sum(append([]byte("blob 6\x00"), []byte("héllo")...))
	if got := HashObject("blob", []byte("héllo")); got != hex.EncodeToString(h[:]) {
		t.Errorf("multi-byte content: %s", got)
	}
}

func TestInitRepoCreatesTheLayoutAndIsIdempotent(t *testing.T) {
	defer guard(t)
	r, _, gitDir := newRepo(t)
	if got := readFile(t, filepath.Join(gitDir, "HEAD")); got != "ref: refs/heads/main\n" {
		t.Fatalf("HEAD: %q", got)
	}
	for _, d := range []string{"objects", "refs/heads"} {
		if fi, err := os.Stat(filepath.Join(gitDir, d)); err != nil || !fi.IsDir() {
			t.Fatalf("%s missing", d)
		}
	}
	if got := readFile(t, filepath.Join(gitDir, "config")); got != "[core]\n\trepositoryformatversion = 0\n\tbare = true\n" {
		t.Fatalf("config: %q", got)
	}
	must(0, func() error { _, err := r.WriteObject("blob", []byte("keep me")); return err }())
	r2 := must(InitRepo(gitDir))
	obj := must(r2.ReadObject(HashObject("blob", []byte("keep me"))))
	if string(obj.Content) != "keep me" {
		t.Fatalf("content: %q", obj.Content)
	}
}

func TestWriteObjectStoresADeflatedHeaderAndContent(t *testing.T) {
	defer guard(t)
	r, _, gitDir := newRepo(t)
	sha := must(r.WriteObject("blob", []byte("hello\n")))
	if sha != "ce013625030ba8dba906f756967f9e9ca394464a" {
		t.Fatalf("sha: %s", sha)
	}
	raw := must(os.ReadFile(filepath.Join(gitDir, "objects", "ce", "013625030ba8dba906f756967f9e9ca394464a")))
	zr := must(zlib.NewReader(bytes.NewReader(raw)))
	var buf bytes.Buffer
	buf.ReadFrom(zr)
	if buf.String() != "blob 6\x00hello\n" {
		t.Fatalf("stored bytes: %q", buf.String())
	}
	if again := must(r.WriteObject("blob", []byte("hello\n"))); again != sha {
		t.Fatal("writing twice must return the same sha")
	}
	// No temporary files are left behind.
	entries := must(os.ReadDir(filepath.Join(gitDir, "objects", "ce")))
	if len(entries) != 1 {
		t.Fatalf("objects/ce has %d entries", len(entries))
	}
}

func TestReadObjectRoundTripsBinaryContentAndRejectsBadObjects(t *testing.T) {
	defer guard(t)
	r, _, gitDir := newRepo(t)
	data := []byte{0, 1, 2, 255, 254, 0, 10}
	sha := must(r.WriteObject("blob", data))
	obj := must(r.ReadObject(sha))
	if obj.Type != "blob" || !bytes.Equal(obj.Content, data) {
		t.Fatalf("got %+v", obj)
	}
	if _, err := r.ReadObject(strings.Repeat("a", 40)); !errors.Is(err, ErrNotFound) || !strings.Contains(err.Error(), "not found") {
		t.Fatalf("missing object: %v", err)
	}
	if _, err := r.ReadObject("../../etc/passwd"); !errors.Is(err, ErrInvalidName) || !strings.Contains(err.Error(), "invalid object name") {
		t.Fatalf("bad name: %v", err)
	}

	// corrupt: valid zlib but wrong content for the name
	path := objectPath(gitDir, sha)
	if err := os.Remove(path); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, compress(t, []byte("blob 3\x00abc")), 0o644); err != nil {
		t.Fatal(err)
	}
	if _, err := r.ReadObject(sha); !errors.Is(err, ErrCorrupt) || !strings.Contains(err.Error(), "corrupt") {
		t.Fatalf("wrong content: %v", err)
	}
	if err := os.WriteFile(path, []byte("not zlib at all"), 0o644); err != nil {
		t.Fatal(err)
	}
	if _, err := r.ReadObject(sha); !errors.Is(err, ErrCorrupt) {
		t.Fatalf("not zlib: %v", err)
	}
}

func TestReadObjectDetectsAWrongSizeInTheHeader(t *testing.T) {
	defer guard(t)
	r, _, gitDir := newRepo(t)
	data := []byte("blob 99\x00abc")
	h := sha1.Sum(data)
	sha := hex.EncodeToString(h[:])
	path := objectPath(gitDir, sha)
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, compress(t, data), 0o644); err != nil {
		t.Fatal(err)
	}
	if _, err := r.ReadObject(sha); !errors.Is(err, ErrCorrupt) {
		t.Fatalf("size mismatch: %v", err)
	}
}

func TestWriteTreeEmptyFlatAndExecutableMode(t *testing.T) {
	defer guard(t)
	r, _, _ := newRepo(t)
	if got := must(r.WriteTree(map[string]File{})); got != EmptyTree {
		t.Fatalf("empty tree: %s", got)
	}
	in := files(map[string]string{"b.txt": "b", "a.txt": "a"})
	in["run.sh"] = File{Content: []byte("#!/bin/sh\n"), Executable: true}
	entries := must(r.ReadTree(must(r.WriteTree(in))))
	want := [][2]string{{"100644", "a.txt"}, {"100644", "b.txt"}, {"100755", "run.sh"}}
	if !reflect.DeepEqual(modeNames(entries), want) {
		t.Fatalf("entries: %v", modeNames(entries))
	}
	if entries[0].SHA != HashObject("blob", []byte("a")) {
		t.Fatalf("blob sha: %s", entries[0].SHA)
	}
}

func TestWriteTreeNestedDirectoriesAndGitOrdering(t *testing.T) {
	defer guard(t)
	r, _, _ := newRepo(t)
	sha := must(r.WriteTree(files(map[string]string{"a/x.txt": "x", "a.txt": "file", "a-b": "dash", "z/y/deep.txt": "deep"})))
	entries := must(r.ReadTree(sha))
	// '-' (0x2d) < '.' (0x2e) < '/' (0x2f): a-b, a.txt, then the directory a (compared as "a/"), then z
	want := [][2]string{{"100644", "a-b"}, {"100644", "a.txt"}, {"40000", "a"}, {"40000", "z"}}
	if !reflect.DeepEqual(modeNames(entries), want) {
		t.Fatalf("entries: %v", modeNames(entries))
	}
	sub := must(r.ReadTree(entries[2].SHA))
	if !reflect.DeepEqual(names(sub), []string{"x.txt"}) {
		t.Fatalf("subtree: %v", names(sub))
	}
}

func TestWriteTreeSortsNamesAsBytes(t *testing.T) {
	defer guard(t)
	r, _, _ := newRepo(t)
	in := map[string]File{"é": {Content: []byte{0, 1}}, "z": {Content: []byte("z")}, "B": {Content: []byte("b")}}
	entries := must(r.ReadTree(must(r.WriteTree(in))))
	// UTF-8 bytes: "B" (0x42) < "z" (0x7a) < "é" (0xc3 0xa9)
	if !reflect.DeepEqual(names(entries), []string{"B", "z", "é"}) {
		t.Fatalf("names: %v", names(entries))
	}
	if obj := must(r.ReadObject(entries[2].SHA)); !bytes.Equal(obj.Content, []byte{0, 1}) {
		t.Fatalf("binary content: %v", obj.Content)
	}
}

func TestWriteTreeIsDeterministic(t *testing.T) {
	defer guard(t)
	r, _, _ := newRepo(t)
	a := must(r.WriteTree(files(map[string]string{"x/1": "1", "y": "2", "x/2": "3"})))
	for i := 0; i < 20; i++ { // map iteration order is random in Go
		b := must(r.WriteTree(files(map[string]string{"x/2": "3", "x/1": "1", "y": "2"})))
		if a != b {
			t.Fatalf("run %d: %s != %s", i, a, b)
		}
	}
}

func TestWriteTreeRejectsDangerousOrAmbiguousPaths(t *testing.T) {
	defer guard(t)
	r, _, _ := newRepo(t)
	for _, bad := range []string{"", "/abs", "../escape", "a/../b", "a//b", "./a", ".git/config", "sub/.git/hooks/x", "sub/.GIT/x", "nul\x00byte", "trailing/"} {
		if _, err := r.WriteTree(files(map[string]string{bad: "x"})); !errors.Is(err, ErrInvalidPath) {
			t.Errorf("path %q: got %v, want ErrInvalidPath", bad, err)
		}
	}
	// Both map orders must be rejected; Go randomizes iteration, so repeat.
	for i := 0; i < 20; i++ {
		_, err := r.WriteTree(files(map[string]string{"a": "file", "a/b": "dir"}))
		if !errors.Is(err, ErrPathConflict) || !strings.Contains(err.Error(), "both a file and a directory") {
			t.Fatalf("conflict: %v", err)
		}
	}
	// Nothing may be written for a rejected tree.
	if _, err := r.ReadObject(HashObject("blob", []byte("x"))); !errors.Is(err, ErrNotFound) {
		t.Fatalf("rejected trees must not write blobs: %v", err)
	}
}

func TestFirstCommitHasNoParentAndWritesTheExactGitTextFormat(t *testing.T) {
	defer guard(t)
	r, _, gitDir := newRepo(t)
	sha := must(r.Commit(CommitOptions{Files: files(map[string]string{"README.md": "hi\n"}), Message: "Initial commit", Author: ada, Time: at(1_700_000_000), Timezone: "+0530"}))
	raw := must(r.ReadObject(sha))
	if raw.Type != "commit" {
		t.Fatalf("type: %s", raw.Type)
	}
	tree := must(r.WriteTree(files(map[string]string{"README.md": "hi\n"})))
	want := "tree " + tree + "\nauthor Ada Lovelace <ada@example.com> 1700000000 +0530\ncommitter Ada Lovelace <ada@example.com> 1700000000 +0530\n\nInitial commit\n"
	if string(raw.Content) != want {
		t.Fatalf("commit text:\n%q\nwant\n%q", raw.Content, want)
	}
	if got := readFile(t, filepath.Join(gitDir, "refs", "heads", "main")); got != sha+"\n" {
		t.Fatalf("ref: %q", got)
	}
}

func TestCommitChainsParentsAndSupportsOtherBranches(t *testing.T) {
	defer guard(t)
	r, _, _ := newRepo(t)
	c1 := must(r.Commit(CommitOptions{Files: files(map[string]string{"a": "1"}), Message: "one\n", Author: ada, Time: at(1)}))
	c2 := must(r.Commit(CommitOptions{Files: files(map[string]string{"a": "2"}), Message: "two\n\nbody text", Author: ada, Time: at(2)}))
	if got := must(r.ReadCommit(c2)); got.Parents[0] != c1 || got.Message != "two\n\nbody text\n" {
		t.Fatalf("c2: %+v", got)
	}
	if got := must(r.ReadCommit(c1)); got.Message != "one\n" {
		t.Fatalf("c1 message: %q", got.Message)
	}
	other := must(r.Commit(CommitOptions{Files: files(map[string]string{"b": "x"}), Message: "feature", Author: ada, Time: at(3), Branch: "feature/x"}))
	if got := must(r.ReadCommit(other)); len(got.Parents) != 0 {
		t.Fatalf("parents: %v", got.Parents)
	}
	if got := shas(must(r.Log("feature/x"))); !reflect.DeepEqual(got, []string{other}) {
		t.Fatalf("log: %v", got)
	}
}

func TestCommitValidatesIdentitiesAndBranchNames(t *testing.T) {
	defer guard(t)
	r, dir, _ := newRepo(t)
	base := CommitOptions{Files: files(map[string]string{"a": "1"}), Message: "m", Time: at(1), Author: ada}
	cases := []struct {
		name   string
		mutate func(o *CommitOptions)
		want   error
	}{
		{"angle brackets", func(o *CommitOptions) { o.Author = Identity{"A <b>", "a@x"} }, ErrInvalidIdentity},
		{"newline in email", func(o *CommitOptions) { o.Author = Identity{"A", "a@x\nparent deadbeef"} }, ErrInvalidIdentity},
		{"empty name", func(o *CommitOptions) { o.Author = Identity{"", "a@x"} }, ErrInvalidIdentity},
		{"branch escape", func(o *CommitOptions) { o.Branch = "../../outside" }, ErrInvalidBranch},
	}
	for _, c := range cases {
		o := base
		c.mutate(&o)
		if _, err := r.Commit(o); !errors.Is(err, c.want) {
			t.Errorf("%s: got %v, want %v", c.name, err, c.want)
		}
	}
	if _, err := os.Stat(filepath.Join(dir, "outside")); err == nil {
		t.Fatal("a branch name must not escape refs/heads")
	}
}

func TestCommitUsesTheCurrentTimeByDefault(t *testing.T) {
	defer guard(t)
	r, _, _ := newRepo(t)
	before := time.Now().Unix()
	sha := must(r.Commit(CommitOptions{Files: files(map[string]string{"a": "1"}), Message: "now", Author: ada}))
	after := time.Now().Unix()
	c := must(r.ReadCommit(sha))
	if c.Author.Time < before || c.Author.Time > after || c.Author.Timezone != "+0000" {
		t.Fatalf("author: %+v", c.Author)
	}
}

func TestReadCommitParsesEveryField(t *testing.T) {
	defer guard(t)
	r, _, _ := newRepo(t)
	c1 := must(r.Commit(CommitOptions{Files: files(map[string]string{"a": "1"}), Message: "first", Author: ada, Time: at(100)}))
	c2 := must(r.Commit(CommitOptions{Files: files(map[string]string{"a": "2"}), Message: "second", Author: Identity{"Bo Peep", "bo@x.org"}, Time: at(200), Timezone: "-0800"}))
	got := must(r.ReadCommit(c2))
	wantAuthor := Signature{Name: "Bo Peep", Email: "bo@x.org", Time: 200, Timezone: "-0800"}
	if !reflect.DeepEqual(got.Parents, []string{c1}) || got.Author != wantAuthor || got.Committer != wantAuthor {
		t.Fatalf("got %+v", got)
	}
	if got.Message != "second\n" || got.SHA != c2 {
		t.Fatalf("message/sha: %+v", got)
	}
	if want := must(r.WriteTree(files(map[string]string{"a": "2"}))); got.Tree != want {
		t.Fatalf("tree: %s want %s", got.Tree, want)
	}
}

func TestLogWalksFirstParentsNewestFirstAndUnknownBranchesAreEmpty(t *testing.T) {
	defer guard(t)
	r, _, _ := newRepo(t)
	if got := must(r.Log("")); len(got) != 0 {
		t.Fatalf("empty repo: %v", got)
	}
	var all []string
	for n, s := range []string{"1", "2", "3"} {
		all = append(all, must(r.Commit(CommitOptions{Files: files(map[string]string{"n": s}), Message: "commit " + s, Author: ada, Time: at(int64(n + 1))})))
	}
	history := must(r.Log(""))
	if !reflect.DeepEqual(shas(history), []string{all[2], all[1], all[0]}) {
		t.Fatalf("log: %v", shas(history))
	}
	var msgs []string
	for _, c := range history {
		msgs = append(msgs, c.Message)
	}
	if !reflect.DeepEqual(msgs, []string{"commit 3\n", "commit 2\n", "commit 1\n"}) {
		t.Fatalf("messages: %q", msgs)
	}
	if got := must(r.Log("main")); len(got) != 3 {
		t.Fatalf("explicit main: %d", len(got))
	}
	if got := must(r.Log("nope")); len(got) != 0 {
		t.Fatalf("unknown branch: %v", got)
	}
}

func TestReadFileAtAndCheckoutRestoreAnyCommit(t *testing.T) {
	defer guard(t)
	r, dir, _ := newRepo(t)
	first := files(map[string]string{"a.txt": "v1", "src/main.js": "console.log(1)"})
	first["bin/run"] = File{Content: []byte("#!/bin/sh\n"), Executable: true}
	c1 := must(r.Commit(CommitOptions{Files: first, Message: "v1", Author: ada, Time: at(1)}))
	c2 := must(r.Commit(CommitOptions{Files: files(map[string]string{"a.txt": "v2", "src/main.js": "console.log(1)"}), Message: "v2", Author: ada, Time: at(2)}))

	read := func(commit, path string) (string, bool) {
		b, ok, err := r.ReadFileAt(commit, path)
		if err != nil {
			t.Fatal(err)
		}
		return string(b), ok
	}
	if got, ok := read(c1, "a.txt"); !ok || got != "v1" {
		t.Fatalf("c1 a.txt: %q %v", got, ok)
	}
	if got, ok := read(c2, "a.txt"); !ok || got != "v2" {
		t.Fatalf("c2 a.txt: %q %v", got, ok)
	}
	if _, ok := read(c2, "bin/run"); ok {
		t.Fatal("bin/run must not exist at c2")
	}
	if _, ok := read(c1, "src"); ok {
		t.Fatal("a directory is not a file")
	}

	out := filepath.Join(dir, "work")
	if got := must(r.Checkout(c1, out)); !reflect.DeepEqual(got, []string{"a.txt", "bin/run", "src/main.js"}) {
		t.Fatalf("checkout: %v", got)
	}
	if got := readFile(t, filepath.Join(out, "src", "main.js")); got != "console.log(1)" {
		t.Fatalf("main.js: %q", got)
	}
	if fi := must(os.Stat(filepath.Join(out, "bin", "run"))); fi.Mode()&0o111 != 0o111 {
		t.Fatalf("bin/run mode %v", fi.Mode())
	}
	if fi := must(os.Stat(filepath.Join(out, "a.txt"))); fi.Mode()&0o111 != 0 {
		t.Fatalf("a.txt mode %v", fi.Mode())
	}
	if got := must(r.Checkout(c2, filepath.Join(dir, "work2"))); !reflect.DeepEqual(got, []string{"a.txt", "src/main.js"}) {
		t.Fatalf("checkout c2: %v", got)
	}
}

func TestIdenticalContentIsStoredOnce(t *testing.T) {
	defer guard(t)
	r, _, gitDir := newRepo(t)
	must(r.Commit(CommitOptions{Files: files(map[string]string{"a": "same", "b": "same"}), Message: "m", Author: ada, Time: at(1)}))
	if _, err := os.Stat(objectPath(gitDir, HashObject("blob", []byte("same")))); err != nil {
		t.Fatal(err)
	}
	count := 0
	filepath.Walk(filepath.Join(gitDir, "objects"), func(_ string, info os.FileInfo, err error) error {
		if err == nil && !info.IsDir() {
			count++
		}
		return nil
	})
	if count != 3 { // one blob, one tree, one commit
		t.Fatalf("object files: %d", count)
	}
}

func TestRealGitCanReadTheRepository(t *testing.T) {
	defer guard(t)
	gitBin, err := exec.LookPath("git")
	if err != nil {
		t.Skip("git is not installed")
	}
	r, _, gitDir := newRepo(t)
	git := func(args ...string) string {
		t.Helper()
		cmd := exec.Command(gitBin, append([]string{"--git-dir=" + gitDir}, args...)...)
		out, err := cmd.CombinedOutput()
		if err != nil {
			t.Fatalf("git %v: %v\n%s", args, err, out)
		}
		return string(out)
	}

	first := files(map[string]string{"README.md": "# demo\n", "src/app.js": "export {}\n", "a.txt": "x", "a/b": "y"})
	first["tools/run.sh"] = File{Content: []byte("#!/bin/sh\n"), Executable: true}
	must(r.Commit(CommitOptions{Files: first, Message: "First\n\nwith a body", Author: ada, Time: at(1_700_000_000)}))
	must(r.Commit(CommitOptions{Files: files(map[string]string{"README.md": "# demo v2\n", "src/app.js": "export {}\n"}), Message: "Second", Author: ada, Time: at(1_700_000_100)}))

	git("fsck", "--strict", "--no-dangling")
	lines := strings.Split(strings.TrimSpace(git("log", "--format=%an|%ae|%at|%s", "main")), "\n")
	wantLog := []string{"Ada Lovelace|ada@example.com|1700000100|Second", "Ada Lovelace|ada@example.com|1700000000|First"}
	if !reflect.DeepEqual(lines, wantLog) {
		t.Fatalf("git log: %q", lines)
	}
	if got := git("show", "main~1:README.md"); got != "# demo\n" {
		t.Fatalf("git show: %q", got)
	}
	if got := git("cat-file", "-t", "main"); got != "commit\n" {
		t.Fatalf("cat-file: %q", got)
	}
	var listing []string
	for _, line := range strings.Split(strings.TrimSpace(git("ls-tree", "main~1")), "\n") {
		f := strings.Fields(line)
		listing = append(listing, f[0]+" "+f[1]+" "+f[3])
	}
	wantListing := []string{"100644 blob README.md", "100644 blob a.txt", "040000 tree a", "040000 tree src", "040000 tree tools"}
	if !reflect.DeepEqual(listing, wantListing) {
		t.Fatalf("ls-tree: %q", listing)
	}
	if got := git("ls-tree", "-r", "main~1"); !regexp.MustCompile(`100755 blob [0-9a-f]{40}\ttools/run\.sh`).MatchString(got) {
		t.Fatalf("ls-tree -r: %q", got)
	}
	tip := must(r.Log("main"))[0].SHA
	if got := strings.TrimSpace(git("rev-parse", "main")); got != tip {
		t.Fatalf("rev-parse: %s want %s", got, tip)
	}
}
