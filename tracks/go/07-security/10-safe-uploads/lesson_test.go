package lesson

import (
	"archive/zip"
	"bytes"
	"encoding/binary"
	"errors"
	"io"
	"os"
	"path/filepath"
	"reflect"
	"sort"
	"strings"
	"testing"
)

var (
	pngData  = []byte("\x89PNG\r\n\x1a\n\x00\x00\x00\x0d")
	jpegData = []byte{0xff, 0xd8, 0xff, 0xe0, 0, 16}
	pdfData  = []byte("%PDF-1.7\n%...")
	zipData  = []byte("PK\x03\x04\x14\x00")
)

func TestStorageName(t *testing.T) {
	r := []byte{0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15}
	for kind, want := range map[string]string{
		"png":  "000102030405060708090a0b0c0d0e0f.png",
		"jpeg": "000102030405060708090a0b0c0d0e0f.jpg",
		"pdf":  "000102030405060708090a0b0c0d0e0f.pdf",
		"zip":  "000102030405060708090a0b0c0d0e0f.zip",
	} {
		got, err := StorageName(kind, r)
		if err != nil || got != want {
			t.Fatalf("%s: got %q err=%v want %q", kind, got, err, want)
		}
	}
	got, err := StorageName("zip", bytes.Repeat([]byte{0xff}, 16))
	if err != nil || got != strings.Repeat("f", 32)+".zip" {
		t.Fatalf("got %q err=%v", got, err)
	}
}

func TestStorageNameRejectsBadInput(t *testing.T) {
	if _, err := StorageName("png", make([]byte, 16)); err != nil {
		t.Fatal(err)
	}
	for _, kind := range []string{"exe", "php", "", "PNG"} {
		if _, err := StorageName(kind, make([]byte, 16)); !errors.Is(err, ErrBadInput) {
			t.Fatalf("kind %q: err=%v", kind, err)
		}
	}
	for _, n := range []int{0, 15, 17} {
		if _, err := StorageName("png", make([]byte, n)); !errors.Is(err, ErrBadInput) {
			t.Fatalf("len %d: err=%v", n, err)
		}
	}
}

func TestSanitizeDisplayName(t *testing.T) {
	cases := []struct{ in, want string }{
		{"report.pdf", "report.pdf"},
		{"../../etc/passwd", "passwd"},
		{`C:\Users\ann\holiday photo.png`, "holiday photo.png"},
		{"/var/www/x.php", "x.php"},
		{`a/b\c/d.txt`, "d.txt"},
		{"a\x00b.txt", "ab.txt"},
		{"evil\u202Egpj.exe", "evilgpj.exe"},
		{"a\u200Bb\uFEFF.txt", "ab.txt"},
		{"bell\x07.txt", "bell.txt"},
		{"<img src=x>.png", "_img src=x_.png"},
		{`a:b"c|d?e*f.txt`, "a_b_c_d_e_f.txt"},
		{"  my   file \t name .txt  ", "my file name .txt"},
		{"line1\nline2.txt", "line1 line2.txt"},
		{"a \x00 b", "a  b"},
		{".htaccess", "htaccess"},
		{"...hidden.", "hidden"},
		{"name.txt. .", "name.txt"},
		{"ünïcode-名前.txt", "ünïcode-名前.txt"},
		{strings.Repeat("a", 300), strings.Repeat("a", 100)},
		{strings.Repeat("é", 150), strings.Repeat("é", 100)},
		{strings.Repeat("😀", 150), strings.Repeat("😀", 100)},
		{strings.Repeat("a", 99) + " .txt", strings.Repeat("a", 99)},
	}
	for _, c := range cases {
		if got := SanitizeDisplayName(c.in); got != c.want {
			t.Errorf("%q: got %q want %q", c.in, got, c.want)
		}
	}
	for _, empty := range []string{"", "   ", "..", ".", "/", "a/", "\u202E", "\x00\x00"} {
		if got := SanitizeDisplayName(empty); got != "upload" {
			t.Errorf("%q: got %q want upload", empty, got)
		}
	}
}

func TestDetectType(t *testing.T) {
	known := map[string][]byte{"png": pngData, "jpeg": jpegData, "pdf": pdfData, "zip": zipData}
	for want, data := range known {
		if got := DetectType(data); got != want {
			t.Errorf("want %s got %q", want, got)
		}
	}
	if got := DetectType([]byte("PK\x05\x06\x00\x00")); got != "zip" {
		t.Errorf("empty zip: %q", got)
	}
	for _, data := range [][]byte{nil, {}, []byte("<html><script>alert(1)</script>"), []byte("GIF89a"), pngData[:7], jpegData[:2], []byte("%PDF"), []byte(" %PDF-1.4"), []byte("PK\x01\x02")} {
		if got := DetectType(data); got != "" {
			t.Errorf("%q: got %q want empty", data, got)
		}
	}
}

func TestValidateUpload(t *testing.T) {
	ok := []struct {
		declared string
		data     []byte
		kind     string
	}{
		{"image/png", pngData, "png"},
		{"IMAGE/JPEG", jpegData, "jpeg"},
		{"application/pdf; charset=binary", pdfData, "pdf"},
		{" application/zip ", zipData, "zip"},
		{"application/x-zip-compressed", zipData, "zip"},
	}
	for _, c := range ok {
		if got, err := ValidateUpload(c.declared, c.data); err != nil || got != c.kind {
			t.Errorf("%q: got %q err=%v", c.declared, got, err)
		}
	}
	html := []byte("<html><script>alert(1)</script></html>")
	for _, declared := range []string{"image/png", "text/html", ""} {
		if _, err := ValidateUpload(declared, html); !errors.Is(err, ErrUnsupportedType) {
			t.Errorf("%q: err=%v", declared, err)
		}
	}
	if _, err := ValidateUpload("image/png", nil); !errors.Is(err, ErrUnsupportedType) {
		t.Errorf("empty content: err=%v", err)
	}
	bad := []struct {
		declared string
		data     []byte
	}{
		{"image/png", pdfData}, {"image/jpeg", pngData}, {"application/octet-stream", pngData}, {"", pngData}, {"", zipData},
	}
	for _, c := range bad {
		if _, err := ValidateUpload(c.declared, c.data); !errors.Is(err, ErrTypeMismatch) {
			t.Errorf("%q: err=%v", c.declared, err)
		}
	}
}

// endlessReader serves zeros and fails the test's read budget instead of hanging.
type endlessReader struct{ served int64 }

func (e *endlessReader) Read(p []byte) (int, error) {
	if e.served > 1<<20 {
		return 0, errors.New("reader was not stopped")
	}
	e.served += int64(len(p))
	return len(p), nil
}

func TestReadLimitedWithinLimit(t *testing.T) {
	got, err := ReadLimited(strings.NewReader("abcdef"), 6)
	if err != nil || string(got) != "abcdef" {
		t.Fatalf("got %q err=%v", got, err)
	}
	got, err = ReadLimited(strings.NewReader(""), 0)
	if err != nil || len(got) != 0 {
		t.Fatalf("got %q err=%v", got, err)
	}
	got, err = ReadLimited(strings.NewReader("abc"), 10)
	if err != nil || string(got) != "abc" {
		t.Fatalf("got %q err=%v", got, err)
	}
}

func TestReadLimitedStopsReading(t *testing.T) {
	er := &endlessReader{}
	if _, err := ReadLimited(er, 10); !errors.Is(err, ErrTooLarge) {
		t.Fatalf("err=%v", err)
	}
	if er.served > 11 {
		t.Fatalf("read %d bytes from the source, at most max+1 = 11 are needed", er.served)
	}
	if _, err := ReadLimited(strings.NewReader("abcdefg"), 6); !errors.Is(err, ErrTooLarge) {
		t.Fatalf("err=%v", err)
	}
	if _, err := ReadLimited(strings.NewReader("a"), 0); !errors.Is(err, ErrTooLarge) {
		t.Fatalf("err=%v", err)
	}
}

func TestReadLimitedReturnsReaderErrors(t *testing.T) {
	boom := errors.New("boom")
	r := io.MultiReader(strings.NewReader("abc"), errReader{boom})
	if _, err := ReadLimited(r, 100); !errors.Is(err, boom) {
		t.Fatalf("err=%v", err)
	}
}

type errReader struct{ err error }

func (e errReader) Read([]byte) (int, error) { return 0, e.err }

func TestSafeEntryNameNormalizes(t *testing.T) {
	cases := map[string]string{
		"a.txt": "a.txt", "dir/a.txt": "dir/a.txt", "./dir//a.txt": "dir/a.txt", "a/../b.txt": "b.txt",
		"dir/": "dir/", "dir/sub/../": "dir/", `dir\a.txt`: "dir/a.txt", "..hidden": "..hidden", "a..b/c": "a..b/c",
	}
	for in, want := range cases {
		if got, err := SafeEntryName(in); err != nil || got != want {
			t.Errorf("%q: got %q err=%v want %q", in, got, err, want)
		}
	}
}

func TestSafeEntryNameRejects(t *testing.T) {
	bad := []string{
		"../evil.txt", "a/../../evil.txt", "..", "../", "a/b/../../../x", "/etc/passwd", "//server/share", `\windows\x`,
		`..\evil.txt`, `a\..\..\evil.txt`, `C:\x.txt`, "c:/x.txt", "C:x.txt", "a\x00b", "", ".", "./", "/", "a/..",
	}
	for _, name := range bad {
		if _, err := SafeEntryName(name); !errors.Is(err, ErrUnsafeEntry) {
			t.Errorf("%q: err=%v", name, err)
		}
	}
}

// ---- archive helpers ----

type zentry struct {
	name    string
	data    []byte
	deflate bool
	mode    os.FileMode // 0 means a regular file
}

func buildZip(t *testing.T, entries []zentry) []byte {
	t.Helper()
	var buf bytes.Buffer
	w := zip.NewWriter(&buf)
	for _, e := range entries {
		h := &zip.FileHeader{Name: e.name, Method: zip.Store}
		if e.deflate {
			h.Method = zip.Deflate
		}
		if e.mode != 0 {
			h.SetMode(e.mode)
		} else {
			h.SetMode(0o644)
		}
		fw, err := w.CreateHeader(h)
		if err != nil {
			t.Fatal(err)
		}
		if len(e.data) > 0 {
			if _, err := fw.Write(e.data); err != nil {
				t.Fatal(err)
			}
		}
	}
	if err := w.Close(); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func tree(t *testing.T, root string) []string {
	t.Helper()
	var out []string
	filepath.WalkDir(root, func(p string, d os.DirEntry, err error) error {
		if err != nil || p == root {
			return nil
		}
		rel, _ := filepath.Rel(root, p)
		if d.IsDir() {
			rel += "/"
		}
		out = append(out, filepath.ToSlash(rel))
		return nil
	})
	sort.Strings(out)
	return out
}

func expectRejected(t *testing.T, data []byte, want error, limits ZipLimits) {
	t.Helper()
	parent := t.TempDir()
	dest := filepath.Join(parent, "dest")
	_, err := ExtractZip(data, dest, limits)
	if !errors.Is(err, want) {
		t.Fatalf("want %v, got %v", want, err)
	}
	if files := tree(t, dest); len(files) != 0 {
		t.Fatalf("a rejected archive wrote %v", files)
	}
	entries, _ := os.ReadDir(parent)
	for _, e := range entries {
		if e.Name() != "dest" {
			t.Fatalf("unexpected %s next to the destination", e.Name())
		}
	}
}

func TestExtractZipWritesFilesAndDirectories(t *testing.T) {
	dest := filepath.Join(t.TempDir(), "out")
	data := buildZip(t, []zentry{
		{name: "docs/", mode: os.ModeDir | 0o755},
		{name: "docs/readme.txt", data: []byte("hello"), deflate: true},
		{name: "data.bin", data: []byte{0, 1, 2, 3}},
		{name: "deep/er/file.txt", data: []byte("nested"), deflate: true},
		{name: "./rel/../norm.txt", data: []byte("normalized")},
		{name: "empty.txt"},
	})
	written, err := ExtractZip(data, dest, ZipLimits{})
	if err != nil {
		t.Fatal(err)
	}
	want := []string{"docs/readme.txt", "data.bin", "deep/er/file.txt", "norm.txt", "empty.txt"}
	if !reflect.DeepEqual(written, want) {
		t.Fatalf("got %v want %v", written, want)
	}
	for name, content := range map[string]string{
		"docs/readme.txt": "hello", "data.bin": "\x00\x01\x02\x03", "deep/er/file.txt": "nested", "norm.txt": "normalized", "empty.txt": "",
	} {
		got, err := os.ReadFile(filepath.Join(dest, filepath.FromSlash(name)))
		if err != nil || string(got) != content {
			t.Errorf("%s: %q err=%v", name, got, err)
		}
	}
	if st, err := os.Stat(filepath.Join(dest, "docs")); err != nil || !st.IsDir() {
		t.Errorf("docs is not a directory: %v", err)
	}
}

func TestExtractZipRejectsZipSlipNames(t *testing.T) {
	for _, name := range []string{"../evil.txt", "a/../../evil.txt", "/tmp/evil.txt", `..\evil.txt`, `C:\evil.txt`} {
		expectRejected(t, buildZip(t, []zentry{{name: name, data: []byte("x")}}), ErrUnsafeEntry, ZipLimits{})
	}
}

func TestExtractZipCreatesNothingOutside(t *testing.T) {
	parent := t.TempDir()
	_, err := ExtractZip(buildZip(t, []zentry{{name: "../evil.txt", data: []byte("x")}}), filepath.Join(parent, "dest"), ZipLimits{})
	if !errors.Is(err, ErrUnsafeEntry) {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(parent, "evil.txt")); err == nil {
		t.Fatal("evil.txt was written outside the destination")
	}
}

func TestExtractZipIsAllOrNothing(t *testing.T) {
	data := buildZip(t, []zentry{
		{name: "good1.txt", data: []byte("a")},
		{name: "good2.txt", data: []byte("b"), deflate: true},
		{name: "../bad.txt", data: []byte("c")},
	})
	expectRejected(t, data, ErrUnsafeEntry, ZipLimits{})
}

func TestExtractZipRejectsSymlinks(t *testing.T) {
	expectRejected(t, buildZip(t, []zentry{{name: "link", data: []byte("/etc/passwd"), mode: os.ModeSymlink | 0o777}}), ErrSymlink, ZipLimits{})
	expectRejected(t, buildZip(t, []zentry{
		{name: "ok.txt", data: []byte("a")},
		{name: "dir/link", data: []byte("../.."), mode: os.ModeSymlink | 0o755},
	}), ErrSymlink, ZipLimits{})
}

func TestExtractZipRejectsDuplicates(t *testing.T) {
	expectRejected(t, buildZip(t, []zentry{{name: "a.txt", data: []byte("1")}, {name: "a.txt", data: []byte("2")}}), ErrDuplicateEntry, ZipLimits{})
	expectRejected(t, buildZip(t, []zentry{{name: "a.txt", data: []byte("1")}, {name: "./a.txt", data: []byte("2")}}), ErrDuplicateEntry, ZipLimits{})
	expectRejected(t, buildZip(t, []zentry{{name: "a", data: []byte("1")}, {name: "a/", mode: os.ModeDir | 0o755}}), ErrDuplicateEntry, ZipLimits{})
}

func TestExtractZipLimitsEntryCount(t *testing.T) {
	var many []zentry
	for _, n := range []string{"f0.txt", "f1.txt", "f2.txt", "f3.txt", "f4.txt"} {
		many = append(many, zentry{name: n, data: []byte(n)})
	}
	expectRejected(t, buildZip(t, many), ErrTooManyEntries, ZipLimits{MaxEntries: 4})
	written, err := ExtractZip(buildZip(t, many), filepath.Join(t.TempDir(), "out"), ZipLimits{MaxEntries: 5})
	if err != nil || len(written) != 5 {
		t.Fatalf("written=%v err=%v", written, err)
	}
	expectRejected(t, buildZip(t, []zentry{{name: "d/", mode: os.ModeDir | 0o755}, {name: "d/a", data: []byte("x")}}), ErrTooManyEntries, ZipLimits{MaxEntries: 1})
	var defaults []zentry
	for i := 0; i < 101; i++ {
		defaults = append(defaults, zentry{name: "f" + strings.Repeat("x", i)})
	}
	expectRejected(t, buildZip(t, defaults), ErrTooManyEntries, ZipLimits{})
}

func TestExtractZipLimitsTotalSize(t *testing.T) {
	two := buildZip(t, []zentry{{name: "a", data: bytes.Repeat([]byte("x"), 600)}, {name: "b", data: bytes.Repeat([]byte("y"), 600)}})
	expectRejected(t, two, ErrArchiveTooLarge, ZipLimits{MaxTotalBytes: 1000})
	expectRejected(t, buildZip(t, []zentry{{name: "a", data: bytes.Repeat([]byte("x"), 1001)}}), ErrArchiveTooLarge, ZipLimits{MaxTotalBytes: 1000})
	written, err := ExtractZip(two, filepath.Join(t.TempDir(), "out"), ZipLimits{MaxTotalBytes: 1200})
	if err != nil || len(written) != 2 {
		t.Fatalf("written=%v err=%v", written, err)
	}
}

func TestExtractZipRejectsZipBomb(t *testing.T) {
	bomb := buildZip(t, []zentry{{name: "zeros.bin", data: make([]byte, 1<<20), deflate: true}})
	if len(bomb) > 5000 {
		t.Fatalf("the bomb should be small on the wire, got %d", len(bomb))
	}
	expectRejected(t, bomb, ErrCompressionRatio, ZipLimits{})
	expectRejected(t, bomb, ErrCompressionRatio, ZipLimits{MaxTotalBytes: 100 << 20})
	written, err := ExtractZip(bomb, filepath.Join(t.TempDir(), "out"), ZipLimits{MaxRatio: 100000})
	if err != nil || !reflect.DeepEqual(written, []string{"zeros.bin"}) {
		t.Fatalf("written=%v err=%v", written, err)
	}
}

func TestExtractZipRatioIsPerEntryAndAllowsText(t *testing.T) {
	text := []byte(strings.Repeat("the quick brown fox jumps over the lazy dog. ", 20))
	data := buildZip(t, []zentry{{name: "fox.txt", data: text, deflate: true}})
	written, err := ExtractZip(data, filepath.Join(t.TempDir(), "out"), ZipLimits{MaxRatio: 100})
	if err != nil || !reflect.DeepEqual(written, []string{"fox.txt"}) {
		t.Fatalf("written=%v err=%v", written, err)
	}
	expectRejected(t, data, ErrCompressionRatio, ZipLimits{MaxRatio: 2})
}

func TestExtractZipRejectsZeroCompressedSize(t *testing.T) {
	data := buildZip(t, []zentry{{name: "a", data: []byte("hello")}})
	cd := bytes.Index(data, []byte("PK\x01\x02"))
	binary.LittleEndian.PutUint32(data[cd+20:], 0)
	expectRejected(t, data, ErrCompressionRatio, ZipLimits{})
}
