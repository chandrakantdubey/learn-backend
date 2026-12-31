package lesson

import (
	"errors"
	"testing"
)

func TestSafeJoinNormalPaths(t *testing.T) {
	cases := map[string]string{
		"a.txt":      "/srv/uploads/a.txt",
		"dir/a.txt":  "/srv/uploads/dir/a.txt",
		"a/../b.txt": "/srv/uploads/b.txt",
		"":           "/srv/uploads",
		".":          "/srv/uploads",
		"..hidden":   "/srv/uploads/..hidden",
		"a..b/c":     "/srv/uploads/a..b/c",
	}
	for in, want := range cases {
		got, err := SafeJoin("/srv/uploads/", in)
		if err != nil || got != want {
			t.Fatalf("%q: got %q err=%v want %q", in, got, err, want)
		}
	}
}

func TestSafeJoinRejectsEscapes(t *testing.T) {
	for _, bad := range []string{"../x", "a/../../x", "..", "/etc/passwd", `..\x`, `a\..\..\x`, "ok\x00.txt", "../../etc/passwd"} {
		if _, err := SafeJoin("/srv/uploads", bad); !errors.Is(err, ErrUnsafePath) {
			t.Fatalf("%q: err=%v", bad, err)
		}
	}
}

func reason(t *testing.T, url string, allowed []string) string {
	t.Helper()
	err := CheckURL(url, allowed)
	var ue *UnsafeURLError
	if !errors.As(err, &ue) {
		t.Fatalf("%q: expected *UnsafeURLError, got %v", url, err)
	}
	return ue.Reason
}

func TestPublicURLsPass(t *testing.T) {
	for _, u := range []string{"https://example.com/path?q=1", "http://93.184.216.34/"} {
		if err := CheckURL(u, nil); err != nil {
			t.Fatalf("%s: %v", u, err)
		}
	}
	if err := CheckURL("https://api.example.com/x", []string{"API.example.com"}); err != nil {
		t.Fatal(err)
	}
}

func TestScheme(t *testing.T) {
	if r := reason(t, "ftp://example.com/", nil); r != "scheme" {
		t.Fatalf("got %s", r)
	}
	if r := reason(t, "gopher://example.com/", nil); r != "scheme" {
		t.Fatalf("got %s", r)
	}
	if r := reason(t, "file:///etc/passwd", nil); r != "malformed" {
		t.Fatalf("got %s", r)
	}
}

func TestUserinfoTrick(t *testing.T) {
	if r := reason(t, "http://allowed.com@evil.com/", []string{"evil.com"}); r != "userinfo" {
		t.Fatalf("got %s", r)
	}
	if r := reason(t, "https://user:pw@example.com/", nil); r != "userinfo" {
		t.Fatalf("got %s", r)
	}
}

func TestAllowlist(t *testing.T) {
	if r := reason(t, "https://evil.com/", []string{"example.com"}); r != "host_not_allowed" {
		t.Fatalf("got %s", r)
	}
	if r := reason(t, "https://sub.example.com/", []string{"example.com"}); r != "host_not_allowed" {
		t.Fatalf("got %s", r)
	}
}

func TestPrivateAndSpecialAddresses(t *testing.T) {
	for _, u := range []string{
		"http://localhost/", "http://app.localhost/", "http://127.0.0.1:8080/", "http://10.0.0.5/",
		"http://192.168.1.1/", "http://172.16.0.1/", "http://169.254.169.254/latest/meta-data/",
		"http://0.0.0.0/", "http://[::1]/", "http://[fe80::1]/",
	} {
		if r := reason(t, u, nil); r != "private_address" {
			t.Fatalf("%s: got %s", u, r)
		}
	}
}

func TestMalformed(t *testing.T) {
	for _, u := range []string{"", "not a url", "http://", "http://example.com:99999/"} {
		if r := reason(t, u, nil); r != "malformed" {
			t.Fatalf("%q: got %s", u, r)
		}
	}
}
