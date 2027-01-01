package lesson

import (
	"fmt"
	"reflect"
	"strings"
	"testing"
	"time"
)

// within runs f and fails the test if it takes longer than five seconds. RE2 is
// linear-time, so this catches hand-written matchers and quadratic code.
func within(t *testing.T, name string, f func() any, want any) {
	t.Helper()
	type outcome struct {
		value any
		panic any
	}
	done := make(chan outcome, 1)
	start := time.Now()
	go func() {
		defer func() {
			if r := recover(); r != nil {
				done <- outcome{panic: r}
			}
		}()
		done <- outcome{value: f()}
	}()
	select {
	case o := <-done:
		if o.panic != nil {
			t.Fatalf("%s: panic: %v", name, o.panic)
		}
		if !reflect.DeepEqual(o.value, want) {
			t.Errorf("%s: got %v, want %v", name, o.value, want)
		}
		if d := time.Since(start); d > 5*time.Second {
			t.Errorf("%s: took %v", name, d)
		}
	case <-time.After(5 * time.Second):
		t.Fatalf("%s: still running after 5s", name)
	}
}

func rep(s string, n int) string { return strings.Repeat(s, n) }

// --- access log ---

const (
	common   = `127.0.0.1 - frank [10/Oct/2000:13:55:36 -0700] "GET /apache_pb.gif HTTP/1.0" 200 2326`
	combined = common + ` "http://example.com/start.html" "Mozilla/4.08 [en] (Win98; I ;Nav)"`
	head     = `1.2.3.4 - - [10/Oct/2000:13:55:36 -0700] `
)

func TestParseAccessLogCommon(t *testing.T) {
	got, ok := ParseAccessLog(common)
	want := AccessLogEntry{
		Host: "127.0.0.1", Ident: "", User: "frank", Time: "10/Oct/2000:13:55:36 -0700",
		Method: "GET", Path: "/apache_pb.gif", Protocol: "HTTP/1.0", Status: 200, Bytes: 2326,
	}
	if !ok || got != want {
		t.Fatalf("got %+v, %v\nwant %+v", got, ok, want)
	}
}

func TestParseAccessLogCombined(t *testing.T) {
	got, ok := ParseAccessLog(combined)
	if !ok {
		t.Fatal("not parsed")
	}
	if got.Referer != "http://example.com/start.html" || got.UserAgent != "Mozilla/4.08 [en] (Win98; I ;Nav)" || got.Status != 200 {
		t.Fatalf("got %+v", got)
	}
}

func TestParseAccessLogDashesMeanAbsent(t *testing.T) {
	got, ok := ParseAccessLog(`10.0.0.1 - - [01/Jan/2024:00:00:00 +0000] "HEAD / HTTP/1.1" 304 - "-" "-"`)
	want := AccessLogEntry{Host: "10.0.0.1", Time: "01/Jan/2024:00:00:00 +0000", Method: "HEAD", Path: "/", Protocol: "HTTP/1.1", Status: 304, Bytes: -1}
	if !ok || got != want {
		t.Fatalf("got %+v, %v\nwant %+v", got, ok, want)
	}
}

func TestParseAccessLogIPv6QueryHTTP2IdentAndUser(t *testing.T) {
	got, ok := ParseAccessLog(`2001:db8::1 alice bob [31/Dec/1999:23:59:59 +0530] "POST /a%20b?x=1&y=[2] HTTP/2" 201 0`)
	want := AccessLogEntry{
		Host: "2001:db8::1", Ident: "alice", User: "bob", Time: "31/Dec/1999:23:59:59 +0530",
		Method: "POST", Path: "/a%20b?x=1&y=[2]", Protocol: "HTTP/2", Status: 201, Bytes: 0,
	}
	if !ok || got != want {
		t.Fatalf("got %+v, %v\nwant %+v", got, ok, want)
	}
}

func TestParseAccessLogEscapedQuotesAreKeptRaw(t *testing.T) {
	got, ok := ParseAccessLog(common + ` "-" "curl \"quoted\" \\ end"`)
	if !ok {
		t.Fatal("not parsed")
	}
	if got.UserAgent != `curl \"quoted\" \\ end` || got.Referer != "" {
		t.Fatalf("got %+v", got)
	}
}

func TestParseAccessLogRejectsMalformed(t *testing.T) {
	bad := []string{
		"", "garbage", common + "\n", common + " extra", common + ` "only-referer"`,
		common + ` "ref" "agent" "third"`, common + ` "unterminated`,
		strings.Replace(common, " 200 ", " 20 ", 1), strings.Replace(common, " 200 ", " 2000 ", 1),
		strings.Replace(common, " 200 ", " OK ", 1), strings.Replace(common, "GET", "get", 1),
		strings.Replace(common, " HTTP/1.0", "", 1), strings.Replace(common, "HTTP/1.0", "FTP/1.0", 1),
		strings.Replace(common, "[10/Oct/2000:13:55:36 -0700]", "10/Oct/2000:13:55:36 -0700", 1),
		strings.Replace(common, "13:55:36", "13:55", 1), strings.Replace(common, "-0700", "0700", 1),
		strings.Replace(common, "127.0.0.1 - frank", "127.0.0.1 frank", 1), strings.Replace(common, " 2326", "", 1),
		strings.Replace(common, `"GET /apache_pb.gif HTTP/1.0"`, "GET /apache_pb.gif HTTP/1.0", 1),
		strings.Replace(common, "GET /apache_pb.gif", "GET  /apache_pb.gif", 1), " " + common,
	}
	for _, line := range bad {
		if got, ok := ParseAccessLog(line); ok {
			t.Errorf("accepted %q as %+v", line, got)
		}
	}
}

func TestParseAccessLogAdversarial(t *testing.T) {
	for i, line := range []string{
		head + `"GET ` + rep("/", 20000),
		head + `"GET / HTTP/1.1" 200 5 "` + rep(`\`, 20000),
		head + `"GET / HTTP/1.1" 200 5 "a" "` + rep(`a\\`, 10000),
		rep(" ", 20000),
		rep("- ", 10000) + "[",
		rep("a", 20000),
	} {
		line := line
		within(t, fmt.Sprintf("case %d", i), func() any { _, ok := ParseAccessLog(line); return ok }, false)
	}
}

// --- semantic versions ---

func sv(major, minor, patch int, pre, build []string) Semver {
	return Semver{major, minor, patch, pre, build}
}

func sameSemver(a, b Semver) bool {
	return a.Major == b.Major && a.Minor == b.Minor && a.Patch == b.Patch &&
		strings.Join(a.Prerelease, "|") == strings.Join(b.Prerelease, "|") && len(a.Prerelease) == len(b.Prerelease) &&
		strings.Join(a.Build, "|") == strings.Join(b.Build, "|") && len(a.Build) == len(b.Build)
}

func TestParseSemverValid(t *testing.T) {
	cases := []struct {
		text string
		want Semver
	}{
		{"0.0.0", sv(0, 0, 0, nil, nil)},
		{"1.2.3", sv(1, 2, 3, nil, nil)},
		{"10.20.30", sv(10, 20, 30, nil, nil)},
		{"1.0.0-alpha", sv(1, 0, 0, []string{"alpha"}, nil)},
		{"1.0.0-alpha.1", sv(1, 0, 0, []string{"alpha", "1"}, nil)},
		{"1.0.0-0.3.7", sv(1, 0, 0, []string{"0", "3", "7"}, nil)},
		{"1.0.0-x.7.z.92", sv(1, 0, 0, []string{"x", "7", "z", "92"}, nil)},
		{"1.0.0-x-y-z.--", sv(1, 0, 0, []string{"x-y-z", "--"}, nil)},
		{"1.0.0-0a", sv(1, 0, 0, []string{"0a"}, nil)},
		{"1.0.0-a-0", sv(1, 0, 0, []string{"a-0"}, nil)},
		{"1.0.0+20130313144700", sv(1, 0, 0, nil, []string{"20130313144700"})},
		{"1.0.0-beta+exp.sha.5114f85", sv(1, 0, 0, []string{"beta"}, []string{"exp", "sha", "5114f85"})},
		{"1.0.0+001", sv(1, 0, 0, nil, []string{"001"})},
		{"1.0.0-rc.1+build.1", sv(1, 0, 0, []string{"rc", "1"}, []string{"build", "1"})},
		{"1.2.3----RC-SNAPSHOT.12.9.1--.12+788", sv(1, 2, 3, []string{"---RC-SNAPSHOT", "12", "9", "1--", "12"}, []string{"788"})},
	}
	for _, c := range cases {
		got, ok := ParseSemver(c.text)
		if !ok || !sameSemver(got, c.want) {
			t.Errorf("%q: got %+v, %v; want %+v", c.text, got, ok, c.want)
		}
	}
}

func TestParseSemverInvalid(t *testing.T) {
	bad := []string{
		"", "1", "1.2", "1.2.3.4", "v1.2.3", "1.2.3 ", " 1.2.3", "1.2.3\n", "01.2.3", "1.02.3", "1.2.03",
		"-1.2.3", "1.2.-3", "1.2.3-", "1.2.3+", "1.2.3-+", "1.2.3-.", "1.2.3-a..b", "1.2.3-a.", "1.2.3-.a",
		"1.2.3-01", "1.2.3-a.01", "1.2.3-a_b", "1.2.3+a_b", "1.2.3+a..b", "1.2.3+.a", "1.2.3-alpha+",
		"1.2.3+build+more", "1.2.3-a+b-c+d", "1.2.x", "a.b.c", "1..3", "1.2.3-\u00e9", "1.2.\u0663",
		"\u0661.2.3",
	}
	for _, text := range bad {
		if got, ok := ParseSemver(text); ok {
			t.Errorf("accepted %q as %+v", text, got)
		}
	}
}

func TestParseSemverLeadingZeros(t *testing.T) {
	if _, ok := ParseSemver("1.0.0+0001"); !ok {
		t.Error("build metadata may have leading zeros")
	}
	if _, ok := ParseSemver("1.0.0-0001"); ok {
		t.Error("numeric prerelease identifiers may not have leading zeros")
	}
	if _, ok := ParseSemver("1.0.0-0"); !ok {
		t.Error("prerelease 0 is valid")
	}
}

func TestParseSemverAdversarial(t *testing.T) {
	for i, text := range []string{
		"1.2.3-" + rep("0", 20000) + "!",
		"1.2.3-" + rep("a.", 10000) + "!",
		"1.2.3+" + rep("a-", 10000) + ".",
		rep("1.", 10000),
		"1.2.3-" + rep("1", 10000) + "." + rep("-", 10000) + "_",
		rep("9", 20000),
	} {
		text := text
		within(t, fmt.Sprintf("case %d", i), func() any { _, ok := ParseSemver(text); return ok }, false)
	}
}

// --- ISO 8601 ---

func TestIsISODateTime(t *testing.T) {
	good := []string{
		"2024-01-01", "0000-01-01", "9999-12-31", "2024-02-30", "2024-04-31",
		"2024-01-01T00:00", "2024-01-01T23:59", "2024-01-01T10:30:00", "2024-01-01T10:30:59", "2016-12-31T23:59:60",
		"2024-01-01T10:30:00Z", "2024-01-01T10:30Z", "2024-01-01T10:30:00.5", "2024-01-01T10:30:00.123456789Z",
		"2024-01-01T10:30:00+01:00", "2024-01-01T10:30:00-08:00", "2024-01-01T10:30+05:30",
		"2024-01-01T10:30:00+00:00", "2024-01-01T10:30:00-23:59",
	}
	for _, text := range good {
		if !IsISODateTime(text) {
			t.Errorf("rejected %q", text)
		}
	}
	bad := []string{
		"", "2024", "2024-01", "24-01-01", "2024-1-1", "2024-001", "20240101", "2024/01/01", "2024-00-10",
		"2024-13-01", "2024-01-00", "2024-01-32", "2024-01-01 ", " 2024-01-01", "2024-01-01\n", "2024-01-01T",
		"2024-01-01T10", "2024-01-01T10:3", "2024-01-01T24:00", "2024-01-01T10:60", "2024-01-01T10:30:61",
		"2024-01-01T10:30:", "2024-01-01T10:30:00.", "2024-01-01T10:30.5", "2024-01-01t10:30",
		"2024-01-01 10:30", "2024-01-01T10:30:00z", "2024-01-01T10:30:00+0100", "2024-01-01T10:30:00+01",
		"2024-01-01T10:30:00+24:00", "2024-01-01T10:30:00+01:60", "2024-01-01T10:30:00 +01:00", "2024-01-01Z",
		"2024-01-01+01:00", "2024-01-01T10:30:00ZZ", "2024-01-01T10:30:00,5", "\u06622024-01-01",
		"2024-01-01T10:30:00Z\n",
	}
	for _, text := range bad {
		if IsISODateTime(text) {
			t.Errorf("accepted %q", text)
		}
	}
}

func TestIsISODateTimeAdversarial(t *testing.T) {
	for i, text := range []string{
		"2024-01-01T10:00:00." + rep("0", 20000) + "x",
		rep("0", 20000),
		"2024-01-01T10:00:00" + rep("+01:00", 20000),
	} {
		text := text
		within(t, fmt.Sprintf("case %d", i), func() any { return IsISODateTime(text) }, false)
	}
}

// --- UUID ---

func TestIsUUID(t *testing.T) {
	good := []string{
		"123e4567-e89b-12d3-a456-426614174000",
		"550e8400-e29b-41d4-a716-446655440000",
		"6ba7b810-9dad-11d1-80b4-00c04fd430c8",
		"6BA7B810-9DAD-11D1-80B4-00C04FD430C8",
		"6ba7B810-9DaD-11d1-80b4-00C04fd430c8",
		"01890a5d-ac96-774b-bcce-b302099a8057",
		"018f0a5d-ac96-8b4b-9cce-b302099a8057",
		"f47ac10b-58cc-3372-a567-0e02b2c3d479",
		"f47ac10b-58cc-5372-b567-0e02b2c3d479",
	}
	for _, text := range good {
		if !IsUUID(text) {
			t.Errorf("rejected %q", text)
		}
	}
	bad := []string{
		"", "not-a-uuid", "00000000-0000-0000-0000-000000000000", "ffffffff-ffff-ffff-ffff-ffffffffffff",
		"123e4567-e89b-02d3-a456-426614174000", "123e4567-e89b-92d3-a456-426614174000",
		"123e4567-e89b-12d3-c456-426614174000", "123e4567-e89b-12d3-0456-426614174000",
		"123e4567e89b12d3a456426614174000", "{123e4567-e89b-12d3-a456-426614174000}",
		"urn:uuid:123e4567-e89b-12d3-a456-426614174000",
		"123e4567-e89b-12d3-a456-42661417400", "123e4567-e89b-12d3-a456-4266141740000",
		"123e456-e89b-12d3-a456-426614174000", "123e4567-e89-12d3-a456-426614174000",
		"123e4567-e89b-12d3-a45-6426614174000", "123e4567-e89b-12d3-a456-42661417400g",
		"123e4567-e89b-12d3-a456-426614174000 ", " 123e4567-e89b-12d3-a456-426614174000",
		"123e4567-e89b-12d3-a456-426614174000\n", "123e4567_e89b_12d3_a456_426614174000",
		"123e4567-e89b-12d3-a456-42661417400\u0660",
	}
	for _, text := range bad {
		if IsUUID(text) {
			t.Errorf("accepted %q", text)
		}
	}
}

func TestIsUUIDAdversarial(t *testing.T) {
	for i, text := range []string{
		rep("a", 20000),
		rep("0123456789abcdef-", 10000),
		rep("123e4567-e89b-12d3-a456-426614174000", 5000),
	} {
		text := text
		within(t, fmt.Sprintf("case %d", i), func() any { return IsUUID(text) }, false)
	}
}

// --- slug ---

func TestIsSlug(t *testing.T) {
	good := []string{"a", "0", "hello", "hello-world", "a-b-c", "2024-review", "v1-2-3", "123", rep("a", 64), rep("ab-", 21) + "a"}
	for _, text := range good {
		if !IsSlug(text) {
			t.Errorf("rejected %q", text)
		}
	}
	bad := []string{
		"", "-", "--", "-a", "a-", "a--b", "Hello", "helloWorld", "hello_world", "hello world", " hello",
		"hello ", "hello\n", "caf\u00e9", "a.b", "a/b", "a+b", rep("a", 65), rep("ab-", 22) + "a", "\u0663", "\u00e9-a",
	}
	for _, text := range bad {
		if IsSlug(text) {
			t.Errorf("accepted %q", text)
		}
	}
}

func TestIsSlugAdversarial(t *testing.T) {
	for i, text := range []string{
		rep("a", 60) + "!",
		rep("a-", 30) + "!",
		rep("a", 20000) + "!",
		rep("a-", 10000) + "!",
		rep("-", 20000),
	} {
		text := text
		within(t, fmt.Sprintf("case %d", i), func() any { return IsSlug(text) }, false)
	}
}

// --- key=value pairs ---

func kv(pairs ...string) []KeyValue {
	out := []KeyValue{}
	for i := 0; i < len(pairs); i += 2 {
		out = append(out, KeyValue{pairs[i], pairs[i+1]})
	}
	return out
}

func checkPairs(t *testing.T, input string, want []KeyValue) {
	t.Helper()
	got := ExtractKeyValues(input)
	if len(got) == 0 && len(want) == 0 {
		return
	}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("ExtractKeyValues(%q)\n got %v\nwant %v", input, got, want)
	}
}

func TestExtractKeyValuesBareAndQuoted(t *testing.T) {
	checkPairs(t, `a=1 b=two c="three four"`, kv("a", "1", "b", "two", "c", "three four"))
	checkPairs(t, `level=info msg="user logged in" user_id=42`, kv("level", "info", "msg", "user logged in", "user_id", "42"))
}

func TestExtractKeyValuesSpecialValuesAndKeys(t *testing.T) {
	checkPairs(t, `a="" b=x=y url=http://h/p?q=1&r=2`, kv("a", "", "b", "x=y", "url", "http://h/p?q=1&r=2"))
	checkPairs(t, `http.status=200 x-request-id=abc _k=1 K9=v`, kv("http.status", "200", "x-request-id", "abc", "_k", "1", "K9", "v"))
}

func TestExtractKeyValuesQuotedValueProtectsContents(t *testing.T) {
	checkPairs(t, `msg="a=1 b=2" c=3`, kv("msg", "a=1 b=2", "c", "3"))
	checkPairs(t, `msg="x, y = z"`, kv("msg", "x, y = z"))
}

func TestExtractKeyValuesUnescaping(t *testing.T) {
	checkPairs(t, `m="say \"hi\"" n="a\\b" o="c\nd"`, kv("m", `say "hi"`, "n", `a\b`, "o", `c\nd`))
	checkPairs(t, `m="ends with backslash\\" z=1`, kv("m", `ends with backslash\`, "z", "1"))
}

func TestExtractKeyValuesWhitespace(t *testing.T) {
	checkPairs(t, "  a=1\t\tb=2\nc=3  ", kv("a", "1", "b", "2", "c", "3"))
}

func TestExtractKeyValuesDuplicatesKept(t *testing.T) {
	checkPairs(t, "a=1 a=2 a=1", kv("a", "1", "a", "2", "a", "1"))
}

func TestExtractKeyValuesSkipsNonPairs(t *testing.T) {
	checkPairs(t, "", kv())
	checkPairs(t, "hello world", kv())
	checkPairs(t, "hello a=1 world b=2", kv("a", "1", "b", "2"))
	checkPairs(t, "=1 2a=3 -k=4 a b= =c", kv())
	checkPairs(t, "x=  y=1", kv("y", "1"))
	checkPairs(t, `a="unterminated b=2`, kv("b", "2"))
	checkPairs(t, "xa=1 a=2", kv("xa", "1", "a", "2"))
	checkPairs(t, `a="x"b=2`, kv("a", "x"))
	checkPairs(t, "key==1", kv("key", "=1"))
}

func TestExtractKeyValuesAdversarial(t *testing.T) {
	for i, text := range []string{
		`a="` + rep(`\`, 20000),
		`a="` + rep(`\`, 40) + "x",
		`k="` + rep("a", 20000),
		rep("a", 20000),
		rep("a", 20000) + "=",
	} {
		text := text
		within(t, fmt.Sprintf("empty %d", i), func() any { return len(ExtractKeyValues(text)) }, 0)
	}
	within(t, "many bare", func() any { return len(ExtractKeyValues(rep("a=1 ", 5000))) }, 5000)
	within(t, "many quoted", func() any { return len(ExtractKeyValues(rep(`a="b" `, 3000))) }, 3000)
	within(t, "after junk", func() any { return ExtractKeyValues(rep("a ", 20000) + "b=1") }, kv("b", "1"))
}

// --- split outside quotes ---

func checkSplit(t *testing.T, input string, want ...string) {
	t.Helper()
	got := SplitOutsideQuotes(input)
	if !reflect.DeepEqual(got, want) {
		t.Errorf("SplitOutsideQuotes(%q)\n got %q\nwant %q", input, got, want)
	}
}

func TestSplitPlainFields(t *testing.T) {
	checkSplit(t, "a,b,c", "a", "b", "c")
	checkSplit(t, "single", "single")
	checkSplit(t, " a , b ", " a ", " b ")
}

func TestSplitEmptyFieldsKept(t *testing.T) {
	checkSplit(t, "", "")
	checkSplit(t, ",", "", "")
	checkSplit(t, "a,", "a", "")
	checkSplit(t, ",a", "", "a")
	checkSplit(t, "a,,b", "a", "", "b")
	checkSplit(t, ",,,", "", "", "", "")
}

func TestSplitCommasInsideQuotes(t *testing.T) {
	checkSplit(t, `a,"b,c",d`, "a", `"b,c"`, "d")
	checkSplit(t, `"a,b"`, `"a,b"`)
	checkSplit(t, `"a,b","c,d"`, `"a,b"`, `"c,d"`)
	checkSplit(t, `"",""`, `""`, `""`)
	checkSplit(t, `x"a,b"y,z`, `x"a,b"y`, "z")
	checkSplit(t, `"a,b",`, `"a,b"`, "")
	checkSplit(t, "\"a\nb\",c", "\"a\nb\"", "c")
}

func TestSplitDoubledQuote(t *testing.T) {
	checkSplit(t, `"say ""hi, there""",x`, `"say ""hi, there"""`, "x")
	checkSplit(t, `"a"",b",c`, `"a"",b"`, "c")
}

func TestSplitSingleQuotesAreOrdinary(t *testing.T) {
	checkSplit(t, "it's,fine,'a,b'", "it's", "fine", "'a", "b'")
}

func TestSplitUnterminatedQuote(t *testing.T) {
	checkSplit(t, `a,"b,c`, "a", `"b,c`)
	checkSplit(t, `"`, `"`)
	checkSplit(t, `a,",,`, "a", `",,`)
}

func TestSplitAdversarial(t *testing.T) {
	within(t, "open quote", func() any { return len(SplitOutsideQuotes(`"` + rep("a", 20000))) }, 1)
	within(t, "many fields", func() any { return len(SplitOutsideQuotes(rep("a,", 5000))) }, 5001)
	within(t, "alternating quotes", func() any { return len(SplitOutsideQuotes(rep(`"a,`, 3000))) }, 1501)
	within(t, "empty quoted", func() any { return len(SplitOutsideQuotes(rep(`"",`, 3000))) }, 3001)
	within(t, "quotes at end", func() any { return len(SplitOutsideQuotes(rep("a", 20000) + "," + rep(`"`, 19999))) }, 2)
	within(t, "commas", func() any { return len(SplitOutsideQuotes(rep(",", 5000))) }, 5001)
}
