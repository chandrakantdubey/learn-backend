package lesson

import (
	"errors"
	"reflect"
	"testing"
)

func ptr(i int) *int { return &i }

func TestParseBasic(t *testing.T) {
	if got := ParseCookieHeader("a=1; b=2;c=3"); !reflect.DeepEqual(got, map[string]string{"a": "1", "b": "2", "c": "3"}) {
		t.Fatalf("got %v", got)
	}
}

func TestFirstEqualsSplitsAndFirstDuplicateWins(t *testing.T) {
	if got := ParseCookieHeader("token=a=b=c; token=other"); !reflect.DeepEqual(got, map[string]string{"token": "a=b=c"}) {
		t.Fatalf("got %v", got)
	}
}

func TestMalformedPairsAreSkipped(t *testing.T) {
	if got := ParseCookieHeader("novalue; =x; ok=1; ;"); !reflect.DeepEqual(got, map[string]string{"ok": "1"}) {
		t.Fatalf("got %v", got)
	}
	if got := ParseCookieHeader(""); got == nil || len(got) != 0 {
		t.Fatalf("got %#v", got)
	}
}

func TestQuotesAndPercentDecoding(t *testing.T) {
	got := ParseCookieHeader(`a="x y"; b=%7Bhi%7D; c=1+1`)
	if !reflect.DeepEqual(got, map[string]string{"a": "x y", "b": "{hi}", "c": "1+1"}) {
		t.Fatalf("got %v", got)
	}
}

func TestSerializeAllAttributesInOrder(t *testing.T) {
	got, err := SerializeSetCookie("sid", "abc", CookieOptions{MaxAge: ptr(60), Path: "/", Domain: "example.com", Secure: true, HTTPOnly: true, SameSite: "Lax"})
	want := "sid=abc; Max-Age=60; Path=/; Domain=example.com; Secure; HttpOnly; SameSite=Lax"
	if err != nil || got != want {
		t.Fatalf("got %q err=%v", got, err)
	}
}

func TestSerializeMinimal(t *testing.T) {
	if got, _ := SerializeSetCookie("a", "1", CookieOptions{}); got != "a=1" {
		t.Fatalf("got %q", got)
	}
	if got, _ := SerializeSetCookie("a", "1", CookieOptions{MaxAge: ptr(0)}); got != "a=1; Max-Age=0" {
		t.Fatalf("got %q", got)
	}
}

func TestValueIsPercentEncodedAndRoundTrips(t *testing.T) {
	raw := "a b;c=\"é\""
	got, err := SerializeSetCookie("data", raw, CookieOptions{})
	if err != nil || got != "data=a%20b%3Bc%3D%22%C3%A9%22" {
		t.Fatalf("got %q err=%v", got, err)
	}
	if back := ParseCookieHeader(got)["data"]; back != raw {
		t.Fatalf("round trip gave %q", back)
	}
}

func TestInvalidNamesAndAttributes(t *testing.T) {
	for _, bad := range []string{"", "a b", "a;b", "a=b", "é", "a\n"} {
		if _, err := SerializeSetCookie(bad, "1", CookieOptions{}); !errors.Is(err, ErrInvalidCookie) {
			t.Fatalf("name %q: err=%v", bad, err)
		}
	}
	bads := []CookieOptions{
		{SameSite: "lax"}, {SameSite: "None"}, {Path: "/; Secure"}, {Domain: "x.com\r\nSet-Cookie: evil=1"},
	}
	for _, o := range bads {
		if _, err := SerializeSetCookie("a", "1", o); !errors.Is(err, ErrInvalidCookie) {
			t.Fatalf("%+v: err=%v", o, err)
		}
	}
	if got, err := SerializeSetCookie("a", "1", CookieOptions{Secure: true, SameSite: "None"}); err != nil || got != "a=1; Secure; SameSite=None" {
		t.Fatalf("got %q err=%v", got, err)
	}
}
