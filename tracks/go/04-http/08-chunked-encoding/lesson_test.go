package lesson

import (
	"bytes"
	"errors"
	"fmt"
	"reflect"
	"strings"
	"testing"
)

var chunked = [][2]string{{"Transfer-Encoding", "chunked"}}

func length(n int) [][2]string { return [][2]string{{"Content-Length", fmt.Sprint(n)}} }

type outcome struct {
	dec      *BodyDecoder
	body     string
	done     bool
	rest     string
	trailers [][2]string
}

func newDec(t *testing.T, h [][2]string, o Options) *BodyDecoder {
	t.Helper()
	d, err := NewBodyDecoder(h, o)
	if err != nil {
		t.Fatalf("NewBodyDecoder: %v", err)
	}
	return d
}

// runPieces feeds the pieces in order and returns an error from the first failing call.
func runPieces(h [][2]string, pieces []string, o Options) (outcome, error) {
	d, err := NewBodyDecoder(h, o)
	if err != nil {
		return outcome{}, err
	}
	var body, rest strings.Builder
	done := d.Done()
	for _, p := range pieces {
		data, dn, r, err := d.Write([]byte(p))
		if err != nil {
			return outcome{}, err
		}
		body.Write(data)
		done = dn
		if dn {
			rest.Write(r)
		} else if len(r) != 0 {
			return outcome{}, errors.New("rest must be empty until done")
		}
	}
	return outcome{d, body.String(), done, rest.String(), d.Trailers()}, nil
}

func run(t *testing.T, h [][2]string, pieces []string, o Options) outcome {
	t.Helper()
	out, err := runPieces(h, pieces, o)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	return out
}

func whole(t *testing.T, h [][2]string, msg string, o Options) outcome {
	t.Helper()
	return run(t, h, []string{msg}, o)
}

func codeOf(err error) string {
	var fe *FramingError
	if errors.As(err, &fe) {
		return fe.Code
	}
	if err == nil {
		return "<nil>"
	}
	return "<not a FramingError: " + err.Error() + ">"
}

func wantCode(t *testing.T, err error, code, label string) {
	t.Helper()
	if codeOf(err) != code {
		t.Fatalf("%s: got %q want %q", label, codeOf(err), code)
	}
}

func failsWith(t *testing.T, h [][2]string, msg string, o Options, code string) {
	t.Helper()
	_, err := runPieces(h, []string{msg}, o)
	wantCode(t, err, code, fmt.Sprintf("%q", msg))
}

func ctorCode(h [][2]string, o Options) string {
	_, err := NewBodyDecoder(h, o)
	return codeOf(err)
}

func bytewise(s string) []string {
	out := make([]string, len(s))
	for i := range s {
		out[i] = s[i : i+1]
	}
	return out
}

func eq(t *testing.T, got, want any, label string) {
	t.Helper()
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("%s: got %#v want %#v", label, got, want)
	}
}

func TestNoFramingHeaders(t *testing.T) {
	d := newDec(t, [][2]string{{"Host", "example.com"}}, Options{})
	if !d.Done() {
		t.Fatal("should be done")
	}
	data, done, rest, err := d.Write([]byte("GET /next HTTP/1.1\r\n"))
	if err != nil || len(data) != 0 || !done || string(rest) != "GET /next HTTP/1.1\r\n" {
		t.Fatalf("got %q %v %q %v", data, done, rest, err)
	}
	if err := d.End(); err != nil {
		t.Fatal(err)
	}
}

func TestContentLengthExact(t *testing.T) {
	r := whole(t, length(5), "helloGET /", Options{})
	eq(t, r.body, "hello", "body")
	eq(t, r.done, true, "done")
	eq(t, r.rest, "GET /", "rest")
}

func TestContentLengthByteByByte(t *testing.T) {
	r := run(t, length(11), bytewise("hello world!"), Options{})
	eq(t, r.body, "hello world", "body")
	eq(t, r.rest, "!", "rest")
	eq(t, r.done, true, "done")
}

func TestContentLengthZero(t *testing.T) {
	d := newDec(t, length(0), Options{})
	if !d.Done() {
		t.Fatal("should be done")
	}
	_, _, rest, _ := d.Write([]byte("abc"))
	eq(t, string(rest), "abc", "rest")
}

func TestContentLengthProgress(t *testing.T) {
	d := newDec(t, [][2]string{{"content-LENGTH", "4"}}, Options{})
	if d.Done() {
		t.Fatal("done too early")
	}
	_, done, _, _ := d.Write([]byte("ab"))
	if done || d.Done() {
		t.Fatal("done too early")
	}
	data, done, _, _ := d.Write([]byte("cd"))
	if !done || !d.Done() || string(data) != "cd" {
		t.Fatalf("got %q %v", data, done)
	}
}

func TestEmptyWrite(t *testing.T) {
	d := newDec(t, length(3), Options{})
	_, done, _, err := d.Write(nil)
	if err != nil || done {
		t.Fatal("empty write should be a no-op")
	}
	_, done, _, err = d.Write([]byte{})
	if err != nil || done {
		t.Fatal("empty write should be a no-op")
	}
	data, done, _, _ := d.Write([]byte("abc"))
	if string(data) != "abc" || !done {
		t.Fatalf("got %q %v", data, done)
	}
}

func TestContentLengthRepeatedIdentical(t *testing.T) {
	eq(t, whole(t, [][2]string{{"Content-Length", "3"}, {"Content-Length", "3"}}, "abc", Options{}).body, "abc", "repeated")
	eq(t, whole(t, [][2]string{{"Content-Length", "3, 3"}}, "abc", Options{}).body, "abc", "list")
	eq(t, whole(t, [][2]string{{"Content-Length", " 03\t"}}, "abcd", Options{}).body, "abc", "zeros")
}

func TestContentLengthConflicts(t *testing.T) {
	cases := [][][2]string{
		{{"Content-Length", "3"}, {"Content-Length", "4"}},
		{{"Content-Length", "3, 4"}},
		{{"Content-Length", "3"}, {"content-length", "03"}},
	}
	for _, h := range cases {
		eq(t, ctorCode(h, Options{}), "conflicting_content_length", fmt.Sprint(h))
	}
}

func TestContentLengthInvalid(t *testing.T) {
	for _, v := range []string{"", "abc", "-1", "+5", "5 5", "0x10", "1e3", "1.5", "5,", ",5", "99999999999999999999"} {
		eq(t, ctorCode([][2]string{{"Content-Length", v}}, Options{}), "invalid_content_length", v)
	}
}

func TestContentLengthLimit(t *testing.T) {
	eq(t, ctorCode(length(11), Options{MaxBodySize: 10}), "body_too_large", "11")
	eq(t, whole(t, length(10), "0123456789", Options{MaxBodySize: 10}).body, "0123456789", "at limit")
	eq(t, ctorCode(length(1048577), Options{}), "body_too_large", "default")
}

func TestTransferEncodingWithContentLength(t *testing.T) {
	cases := [][][2]string{
		{{"Transfer-Encoding", "chunked"}, {"Content-Length", "5"}},
		{{"content-length", "5"}, {"TRANSFER-ENCODING", "chunked"}},
		{{"Transfer-Encoding", "chunked"}, {"Content-Length", "abc"}},
		{{"Transfer-Encoding", "gzip"}, {"Content-Length", "5"}},
	}
	for _, h := range cases {
		eq(t, ctorCode(h, Options{}), "conflicting_framing", fmt.Sprint(h))
	}
}

func TestUnsupportedTransferEncoding(t *testing.T) {
	for _, v := range []string{"gzip", "gzip, chunked", "chunked, gzip", "chunked, chunked", "identity", "", "xchunked", "chunked;q=1"} {
		eq(t, ctorCode([][2]string{{"Transfer-Encoding", v}}, Options{}), "unsupported_transfer_encoding", v)
	}
	eq(t, ctorCode([][2]string{{"Transfer-Encoding", "chunked"}, {"Transfer-Encoding", "chunked"}}, Options{}), "unsupported_transfer_encoding", "twice")
	eq(t, ctorCode([][2]string{{"Transfer-Encoding", "gzip"}, {"Transfer-Encoding", "chunked"}}, Options{}), "unsupported_transfer_encoding", "gzip+chunked")
}

func TestChunkedCaseInsensitive(t *testing.T) {
	eq(t, whole(t, [][2]string{{"transfer-encoding", " Chunked "}}, "1\r\na\r\n0\r\n\r\n", Options{}).body, "a", "body")
}

func TestChunkedBasic(t *testing.T) {
	r := whole(t, chunked, "5\r\nhello\r\n6\r\n world\r\n0\r\n\r\n", Options{})
	eq(t, r.body, "hello world", "body")
	eq(t, r.done, true, "done")
	eq(t, r.rest, "", "rest")
	eq(t, len(r.trailers), 0, "trailers")
	eq(t, whole(t, chunked, "0\r\n\r\n", Options{}).done, true, "empty")
}

func TestChunkedHexSizes(t *testing.T) {
	data := "0123456789abcdefghij"
	eq(t, whole(t, chunked, "a\r\n"+data[:10]+"\r\nA\r\n"+data[10:]+"\r\n0\r\n\r\n", Options{}).body, data, "a/A")
	eq(t, whole(t, chunked, "0000014\r\n"+data+"\r\n0\r\n\r\n", Options{}).body, data, "zeros")
	big := strings.Repeat("x", 255)
	eq(t, whole(t, chunked, "fF\r\n"+big+"\r\n0\r\n\r\n", Options{}).body, big, "fF")
	eq(t, whole(t, chunked, "Ff\r\n"+big+"\r\n000\r\n\r\n", Options{}).body, big, "Ff")
}

func TestChunkedExtensionsIgnored(t *testing.T) {
	r := whole(t, chunked, "5;name=value\r\nhello\r\n3 ;a=\"b;c\"\r\nabc\r\n2\t;x\r\nde\r\n0;last=1\r\n\r\n", Options{})
	eq(t, r.body, "helloabcde", "body")
	eq(t, r.done, true, "done")
}

func TestChunkedDataWithCRLF(t *testing.T) {
	eq(t, whole(t, chunked, "6\r\na\r\nb\r\n\r\n0\r\n\r\n", Options{}).body, "a\r\nb\r\n", "body")
}

func TestChunkedBinary(t *testing.T) {
	all := make([]byte, 256)
	for i := range all {
		all[i] = byte(i)
	}
	d := newDec(t, chunked, Options{})
	msg := append(append([]byte("100\r\n"), all...), "\r\n0\r\n\r\n"...)
	data, done, _, err := d.Write(msg)
	if err != nil || !done || !bytes.Equal(data, all) {
		t.Fatalf("binary body mismatch: %v %v", err, done)
	}
}

func TestChunkedTrailers(t *testing.T) {
	r := whole(t, chunked, "3\r\nabc\r\n0\r\nExpires: never\r\nX-Sum:\t  42 \t\r\nEmpty:\r\n\r\n", Options{})
	eq(t, r.body, "abc", "body")
	eq(t, r.done, true, "done")
	eq(t, r.trailers, [][2]string{{"expires", "never"}, {"x-sum", "42"}, {"empty", ""}}, "trailers")
}

func TestChunkedRestAfterEnd(t *testing.T) {
	next := "GET /admin HTTP/1.1\r\nHost: x\r\n\r\n"
	r := whole(t, chunked, "3\r\nabc\r\n0\r\n\r\n"+next, Options{})
	eq(t, r.body, "abc", "body")
	eq(t, r.rest, next, "rest")
	tr := whole(t, chunked, "0\r\nA: b\r\n\r\n"+next, Options{})
	eq(t, tr.rest, next, "rest with trailers")
	eq(t, tr.trailers, [][2]string{{"a", "b"}}, "trailers")
}

func TestChunkedHiddenRequestStaysBody(t *testing.T) {
	hidden := "GET /admin HTTP/1.1\r\n\r\n"
	r := whole(t, chunked, fmt.Sprintf("%x\r\n%s\r\n0\r\n\r\n", len(hidden), hidden), Options{})
	eq(t, r.body, hidden, "body")
	eq(t, r.rest, "", "rest")
}

func TestChunkedEverySplit(t *testing.T) {
	msg := "5;e=1\r\nhello\r\nA\r\n0123456789\r\n0\r\nT-One: 1\r\nT-Two: 2\r\n\r\nNEXT"
	want := whole(t, chunked, msg, Options{})
	eq(t, want.body, "hello0123456789", "body")
	eq(t, want.rest, "NEXT", "rest")
	for i := 0; i <= len(msg); i++ {
		r := run(t, chunked, []string{msg[:i], msg[i:]}, Options{})
		if r.body != want.body || r.rest != want.rest || !r.done || !reflect.DeepEqual(r.trailers, want.trailers) {
			t.Fatalf("split at %d: %+v", i, r)
		}
	}
	b := run(t, chunked, bytewise(msg), Options{})
	if b.body != want.body || b.rest != "NEXT" || !reflect.DeepEqual(b.trailers, want.trailers) {
		t.Fatalf("bytewise: %+v", b)
	}
}

func TestChunkedDoneOnlyAfterFinalLine(t *testing.T) {
	d := newDec(t, chunked, Options{})
	for _, part := range []string{"3\r\nabc\r\n", "0\r\n", "X: y\r\n", "\r"} {
		_, done, _, err := d.Write([]byte(part))
		if err != nil || done || d.Done() {
			t.Fatalf("%q: done too early (err %v)", part, err)
		}
	}
	_, done, _, _ := d.Write([]byte("\n"))
	if !done || !d.Done() {
		t.Fatal("should be done")
	}
}

func TestChunkedInvalidSizes(t *testing.T) {
	bad := []string{"\r\n", "g\r\n", "x5\r\n", "-1\r\n", "+5\r\n", "0x5\r\n", " 5\r\n", "5 \r\n", "5x\r\n", ";ext\r\n", "1234567890123456\r\n", "0000000000000005\r\n"}
	for _, line := range bad {
		failsWith(t, chunked, line+"hello\r\n0\r\n\r\n", Options{}, "invalid_chunk_size")
	}
}

func TestChunkedBareLFAndStrayCR(t *testing.T) {
	failsWith(t, chunked, "5\nhello\r\n0\r\n\r\n", Options{}, "invalid_chunk_size")
	failsWith(t, chunked, "5;a\rb\r\nhello\r\n0\r\n\r\n", Options{}, "invalid_chunk_size")
	failsWith(t, chunked, "5\r\r\nhello\r\n0\r\n\r\n", Options{}, "invalid_chunk_size")
}

func TestChunkedMissingCRLF(t *testing.T) {
	failsWith(t, chunked, "5\r\nhelloXX0\r\n\r\n", Options{}, "missing_chunk_crlf")
	failsWith(t, chunked, "5\r\nhello\n0\r\n\r\n", Options{}, "missing_chunk_crlf")
	failsWith(t, chunked, "5\r\nhello\rX0\r\n\r\n", Options{}, "missing_chunk_crlf")
	failsWith(t, chunked, "3\r\nhello\r\n0\r\n\r\n", Options{}, "missing_chunk_crlf")
}

func TestChunkedErrorAtBadByte(t *testing.T) {
	d := newDec(t, chunked, Options{})
	if _, _, _, err := d.Write([]byte("5\r\nhello")); err != nil {
		t.Fatal(err)
	}
	_, _, _, err := d.Write([]byte("X"))
	wantCode(t, err, "missing_chunk_crlf", "X")
}

func TestEndIncomplete(t *testing.T) {
	d := newDec(t, chunked, Options{})
	d.Write([]byte("5\r\nhello\r\n"))
	wantCode(t, d.End(), "incomplete_body", "no last chunk")
	e := newDec(t, chunked, Options{})
	e.Write([]byte("0\r\nX: y\r\n"))
	wantCode(t, e.End(), "incomplete_body", "no final line")
}

func TestEndContentLength(t *testing.T) {
	d := newDec(t, length(5), Options{})
	d.Write([]byte("abc"))
	wantCode(t, d.End(), "incomplete_body", "short")
	d.Write([]byte("de"))
	if err := d.End(); err != nil {
		t.Fatal(err)
	}
	c := newDec(t, chunked, Options{})
	c.Write([]byte("0\r\n\r\n"))
	if err := c.End(); err != nil {
		t.Fatal(err)
	}
}

func TestChunkedBodyLimit(t *testing.T) {
	o := Options{MaxBodySize: 10}
	d := newDec(t, chunked, o)
	data, _, _, err := d.Write([]byte("6\r\nabcdef\r\n"))
	if err != nil || string(data) != "abcdef" {
		t.Fatalf("got %q %v", data, err)
	}
	_, _, _, err = d.Write([]byte("5\r\n"))
	wantCode(t, err, "body_too_large", "5 more")
	failsWith(t, chunked, "B\r\n", o, "body_too_large")
	eq(t, whole(t, chunked, "A\r\n0123456789\r\n0\r\n\r\n", o).body, "0123456789", "exact")
	eq(t, whole(t, chunked, "6\r\nabcdef\r\n4\r\nghij\r\n0\r\n\r\n", o).body, "abcdefghij", "two")
	failsWith(t, chunked, "6\r\nabcdef\r\n5\r\nghijk\r\n0\r\n\r\n", o, "body_too_large")
}

func TestChunkedHugeSize(t *testing.T) {
	failsWith(t, chunked, "ffffffffff\r\n", Options{}, "body_too_large")
	failsWith(t, chunked, "7fffffffffffffff\r\n", Options{}, "invalid_chunk_size")
}

func TestChunkedLineLimit(t *testing.T) {
	o := Options{MaxLineLength: 64}
	failsWith(t, chunked, "5;"+strings.Repeat("a", 200), o, "line_too_long")
	failsWith(t, chunked, strings.Repeat("0", 100), o, "line_too_long")
	failsWith(t, chunked, "0\r\nX: "+strings.Repeat("a", 200), o, "line_too_long")
	r := whole(t, chunked, "5;"+strings.Repeat("a", 40)+"\r\nhhhhh\r\n0\r\n\r\n", o)
	eq(t, r.body, "hhhhh", "fits")
	big := strings.Repeat("d", 256)
	eq(t, len(whole(t, chunked, "100\r\n"+big+"\r\n0\r\n\r\n", Options{MaxLineLength: 16}).body), 256, "data not limited")
}

func TestChunkedDefaultLineLimit(t *testing.T) {
	failsWith(t, chunked, "5;"+strings.Repeat("a", 1100), Options{}, "line_too_long")
}

func TestChunkedInvalidTrailers(t *testing.T) {
	cases := []string{"no colon\r\n", " folded: x\r\n", "\tfolded: x\r\n", "bad name: x\r\n", ": empty name\r\n", "Content-Length: 5\r\n", "content-length: 5\r\n", "Transfer-Encoding: chunked\r\n", "A: b\n"}
	for _, line := range cases {
		failsWith(t, chunked, "0\r\n"+line+"\r\n", Options{}, "invalid_trailer")
	}
}

func TestChunkedTrailerLimit(t *testing.T) {
	failsWith(t, chunked, "0\r\n"+strings.Repeat("X-A: 1\r\n", 20)+"\r\n", Options{MaxTrailerBytes: 64}, "trailers_too_large")
	eq(t, whole(t, chunked, "0\r\nA: b\r\n\r\n", Options{MaxTrailerBytes: 8}).done, true, "exact")
	failsWith(t, chunked, "0\r\nA: b\r\n\r\n", Options{MaxTrailerBytes: 7}, "trailers_too_large")
	eq(t, whole(t, chunked, "0;some=extension\r\n\r\n", Options{MaxTrailerBytes: 2}).done, true, "size line not counted")
}

func TestFailedDecoderStaysFailed(t *testing.T) {
	d := newDec(t, chunked, Options{})
	_, _, _, err := d.Write([]byte("zz\r\n"))
	wantCode(t, err, "invalid_chunk_size", "first")
	_, done, _, err := d.Write([]byte("0\r\n\r\n"))
	wantCode(t, err, "invalid_chunk_size", "second")
	if done || d.Done() {
		t.Fatal("failed decoder must not be done")
	}
}

func TestWriteAfterDone(t *testing.T) {
	d := newDec(t, chunked, Options{})
	d.Write([]byte("0\r\n\r\n"))
	data, done, rest, err := d.Write([]byte("5\r\nhello"))
	if err != nil || len(data) != 0 || !done || string(rest) != "5\r\nhello" {
		t.Fatalf("got %q %v %q %v", data, done, rest, err)
	}
	l := newDec(t, length(1), Options{})
	l.Write([]byte("x"))
	_, _, rest, _ = l.Write([]byte("yz"))
	eq(t, string(rest), "yz", "rest")
}

func TestTrailersIsCopy(t *testing.T) {
	d := newDec(t, chunked, Options{})
	d.Write([]byte("0\r\nA: b\r\n\r\n"))
	tr := d.Trailers()
	tr[0][0] = "evil"
	_ = append(tr, [2]string{"x", "y"})
	eq(t, d.Trailers(), [][2]string{{"a", "b"}}, "trailers")
}

func TestDecodersIndependent(t *testing.T) {
	a := newDec(t, chunked, Options{})
	c := newDec(t, length(3), Options{})
	a.Write([]byte("3\r\nab"))
	data, _, _, _ := c.Write([]byte("xyz"))
	eq(t, string(data), "xyz", "c")
	data, _, _, _ = a.Write([]byte("c\r\n0\r\n\r\n"))
	eq(t, string(data), "c", "a")
}
