package lesson

import (
	"reflect"
	"strings"
	"testing"
	"time"
)

func utc(y int, mo time.Month, d, h, mi, s int) time.Time {
	return time.Date(y, mo, d, h, mi, s, 0, time.UTC)
}

func i64(n int64) *int64 { return &n }

func mustSet(t *testing.T, name, value string, o Options) string {
	t.Helper()
	got, err := SetCookie(name, value, o)
	if err != nil {
		t.Fatalf("SetCookie(%q, %q, %+v) error: %v", name, value, o, err)
	}
	return got
}

func expectSet(t *testing.T, want, name, value string, o Options) {
	t.Helper()
	if got := mustSet(t, name, value, o); got != want {
		t.Fatalf("got %q want %q", got, want)
	}
}

func bad(t *testing.T, name, value string, o Options) {
	t.Helper()
	if got, err := SetCookie(name, value, o); err == nil {
		t.Fatalf("SetCookie(%q, %q, %+v) = %q, want an error", name, value, o, got)
	}
}

func TestBareEmptyAndQuotedValues(t *testing.T) {
	expectSet(t, "sid=abc", "sid", "abc", Options{})
	expectSet(t, "sid=", "sid", "", Options{})
	expectSet(t, `sid="abc"`, "sid", `"abc"`, Options{})
	expectSet(t, "sid=a=b==", "sid", "a=b==", Options{})
}

func TestEveryTokenCharacterInAName(t *testing.T) {
	name := "!#$%&'*+-.^_`|~aZ09"
	expectSet(t, name+"=v", name, "v", Options{})
}

func TestInvalidNames(t *testing.T) {
	for _, name := range []string{"", "a b", "a;b", "a=b", "a,b", `a"b`, "a(b)", "a/b", "a\r\nb", "a\tb", "é", "a\x7f", "a\n"} {
		bad(t, name, "v", Options{})
	}
}

func TestValuesThatBreakOutOfTheHeader(t *testing.T) {
	for _, v := range []string{"a b", "a;b", "a,b", `a"b`, `a\b`, "a\r\nSet-Cookie: x=1", "a\nb", "a\tb", "\x7f", "é", `"abc`, `abc"`, `"a b"`, `"a"b"`, "a\n"} {
		bad(t, "a", v, Options{})
	}
}

func TestAttributeOrderWithEveryAttribute(t *testing.T) {
	o := Options{
		Expires: utc(1994, 11, 6, 8, 49, 37), MaxAge: i64(3600), Domain: "example.com", Path: "/docs",
		Secure: true, HttpOnly: true, SameSite: "lax", Partitioned: true,
	}
	expectSet(t, "id=a3fWa; Expires=Sun, 06 Nov 1994 08:49:37 GMT; Max-Age=3600; Domain=example.com; Path=/docs; Secure; HttpOnly; SameSite=Lax; Partitioned", "id", "a3fWa", o)
}

func TestFlagsOnlyWhenTrue(t *testing.T) {
	expectSet(t, "a=b", "a", "b", Options{})
	expectSet(t, "a=b; HttpOnly", "a", "b", Options{HttpOnly: true})
}

func TestExpiresIsIMFFixdate(t *testing.T) {
	expectSet(t, "a=b; Expires=Fri, 05 Jan 2024 03:04:05 GMT", "a", "b", Options{Expires: utc(2024, 1, 5, 3, 4, 5)})
	expectSet(t, "a=b; Expires=Fri, 31 Dec 2038 23:59:59 GMT", "a", "b", Options{Expires: utc(2038, 12, 31, 23, 59, 59)})
	expectSet(t, "a=b; Expires=Thu, 01 Jan 1970 00:00:00 GMT", "a", "b", Options{Expires: utc(1970, 1, 1, 0, 0, 0)})
}

func TestExpiresConvertsOtherZonesToGMT(t *testing.T) {
	plus2 := time.FixedZone("plus2", 2*3600)
	expectSet(t, "a=b; Expires=Thu, 04 Jan 2024 23:04:05 GMT", "a", "b", Options{Expires: time.Date(2024, 1, 5, 1, 4, 5, 0, plus2)})
}

func TestExpiresOutOfRange(t *testing.T) {
	bad(t, "a", "b", Options{Expires: utc(1600, 1, 1, 0, 0, 0)})
	bad(t, "a", "b", Options{Expires: utc(10000, 1, 1, 0, 0, 0)})
}

func TestMaxAgeIntegers(t *testing.T) {
	expectSet(t, "a=b; Max-Age=0", "a", "b", Options{MaxAge: i64(0)})
	expectSet(t, "a=b; Max-Age=-1", "a", "b", Options{MaxAge: i64(-1)})
	expectSet(t, "a=b; Max-Age=31536000", "a", "b", Options{MaxAge: i64(31536000)})
}

func TestDomain(t *testing.T) {
	expectSet(t, "a=b; Domain=example.com", "a", "b", Options{Domain: "example.com"})
	expectSet(t, "a=b; Domain=example.com", "a", "b", Options{Domain: ".example.com"})
	expectSet(t, "a=b; Domain=localhost", "a", "b", Options{Domain: "localhost"})
	expectSet(t, "a=b; Domain=a-b.x1.org", "a", "b", Options{Domain: "a-b.x1.org"})
	for _, d := range []string{".", "..example.com", "exa mple.com", "a;b.com", "example.com/x", "ex_ample.com", "-a.com", "a-.com", "a..com", "example.com.", "é.com", "a.com\r\nX: 1", "a.com\n", strings.Repeat("a", 1025)} {
		bad(t, "a", "b", Options{Domain: d})
	}
}

func TestPath(t *testing.T) {
	expectSet(t, "a=b; Path=/", "a", "b", Options{Path: "/"})
	expectSet(t, "a=b; Path=/a b/c", "a", "b", Options{Path: "/a b/c"})
	for _, p := range []string{"a", "/a;b", "/a\nb", "/a\r\nb", "/a\x7f", "/é", "/a\n"} {
		bad(t, "a", "b", Options{Path: p})
	}
	got := mustSet(t, "a", "b", Options{Path: "/" + strings.Repeat("p", 1023)})
	if len(got) != len("a=b; Path=")+1024 {
		t.Fatalf("length %d", len(got))
	}
	bad(t, "a", "b", Options{Path: "/" + strings.Repeat("p", 1024)})
}

func TestSameSite(t *testing.T) {
	expectSet(t, "a=b; SameSite=Strict", "a", "b", Options{SameSite: "strict"})
	expectSet(t, "a=b; SameSite=Lax", "a", "b", Options{SameSite: "LAX"})
	expectSet(t, "a=b; Secure; SameSite=None", "a", "b", Options{SameSite: "None", Secure: true})
	for _, v := range []string{"loose", "Lax; Secure", " lax"} {
		bad(t, "a", "b", Options{SameSite: v})
	}
}

func TestSameSiteNoneRequiresSecure(t *testing.T) {
	bad(t, "a", "b", Options{SameSite: "None"})
	bad(t, "a", "b", Options{SameSite: "none", Secure: false})
}

func TestPartitionedRequiresSecure(t *testing.T) {
	expectSet(t, "a=b; Secure; Partitioned", "a", "b", Options{Partitioned: true, Secure: true})
	bad(t, "a", "b", Options{Partitioned: true})
}

func TestSecurePrefix(t *testing.T) {
	expectSet(t, "__Secure-a=b; Secure", "__Secure-a", "b", Options{Secure: true})
	bad(t, "__Secure-a", "b", Options{})
	bad(t, "__secure-a", "b", Options{HttpOnly: true})
	bad(t, "__SECURE-a", "b", Options{})
	expectSet(t, "x__Secure-a=b", "x__Secure-a", "b", Options{})
}

func TestHostPrefix(t *testing.T) {
	expectSet(t, "__Host-a=b; Path=/; Secure", "__Host-a", "b", Options{Secure: true, Path: "/"})
	expectSet(t, "__host-a=b; Path=/; Secure", "__host-a", "b", Options{Secure: true, Path: "/"})
	bad(t, "__Host-a", "b", Options{Path: "/"})
	bad(t, "__Host-a", "b", Options{Secure: true})
	bad(t, "__Host-a", "b", Options{Secure: true, Path: "/app"})
	bad(t, "__Host-a", "b", Options{Secure: true, Path: "/", Domain: "example.com"})
	bad(t, "__HOST-a", "b", Options{})
}

func TestSizeLimit(t *testing.T) {
	if got := mustSet(t, strings.Repeat("a", 10), strings.Repeat("b", 4086), Options{}); len(got) != 4097 {
		t.Fatalf("length %d", len(got))
	}
	bad(t, strings.Repeat("a", 10), strings.Repeat("b", 4087), Options{})
	bad(t, strings.Repeat("a", 4097), "", Options{})
	if got := mustSet(t, "a", `"`+strings.Repeat("b", 4093)+`"`, Options{}); len(got) != 4097 {
		t.Fatalf("length %d", len(got))
	}
	bad(t, "a", `"`+strings.Repeat("b", 4094)+`"`, Options{})
}

func expectParse(t *testing.T, header string, want []Pair) {
	t.Helper()
	got := ParseCookieHeader(header)
	if len(got) == 0 && len(want) == 0 {
		return
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("ParseCookieHeader(%q) = %+v, want %+v", header, got, want)
	}
}

func TestParseOrderAndDuplicates(t *testing.T) {
	expectParse(t, "a=1; b=2", []Pair{{"a", "1"}, {"b", "2"}})
	expectParse(t, "a=1; a=2; b=3; a=4", []Pair{{"a", "1"}, {"a", "2"}, {"b", "3"}, {"a", "4"}})
}

func TestParseTrimsSpacesAndTabs(t *testing.T) {
	expectParse(t, "  a=1 ;\tb = 2\t;c=3", []Pair{{"a", "1"}, {"b", "2"}, {"c", "3"}})
}

func TestParseQuotes(t *testing.T) {
	expectParse(t, `a="xyz"; b=""; c="a b"; d=""x""`, []Pair{{"a", "xyz"}, {"b", ""}})
	expectParse(t, `a="abc; b=2`, []Pair{{"b", "2"}})
}

func TestParseSplitsAtFirstEquals(t *testing.T) {
	expectParse(t, "t=YWJj==; u=a=b=c", []Pair{{"t", "YWJj=="}, {"u", "a=b=c"}})
	expectParse(t, "a=", []Pair{{"a", ""}})
}

func TestParseSkipsMalformedPieces(t *testing.T) {
	expectParse(t, "novalue; a=1; =x; b c=1; d=e f; g=h,i; ;; j=2;", []Pair{{"a", "1"}, {"j", "2"}})
}

func TestParseSkipsControlAndNonASCII(t *testing.T) {
	expectParse(t, "a=1\r\nb=2; c=é; d=\x7f; e=5", []Pair{{"e", "5"}})
	expectParse(t, "a=1\n", nil)
}

func TestParseEmptyHeader(t *testing.T) {
	expectParse(t, "", nil)
	expectParse(t, " ; ", nil)
}

func TestParseDoesNotPercentDecode(t *testing.T) {
	expectParse(t, "a=hello%20world", []Pair{{"a", "hello%20world"}})
}

func TestParseSizeLimit(t *testing.T) {
	ok := strings.Repeat("a", 10) + "=" + strings.Repeat("b", 4086)
	tooBig := strings.Repeat("a", 10) + "=" + strings.Repeat("b", 4087)
	got := ParseCookieHeader(tooBig + "; z=1; " + ok)
	if len(got) != 2 || got[0].Name != "z" || got[1].Name != strings.Repeat("a", 10) {
		t.Fatalf("got %d pairs", len(got))
	}
}

func TestRoundTrip(t *testing.T) {
	header := mustSet(t, "sid", `"q1w2=="`, Options{Path: "/"})
	expectParse(t, strings.SplitN(header, "; ", 2)[0], []Pair{{"sid", "q1w2=="}})
}
