package lesson

import (
	"encoding/hex"
	"testing"
)

func TestKnownVectors(t *testing.T) {
	cases := []struct {
		pw, salt string
		iter, n  int
		want     string
	}{
		{"password", "salt", 1, 32, "120fb6cffcf8b32c43e7225256c4f837a86548c92ccc35480805987cb70be17b"},
		{"password", "salt", 4096, 32, "c5e478d59288c841aa530db6845c4c8d962893a001ce4e11a4963873aa98134a"},
		{"passwordPASSWORDpassword", "saltSALTsaltSALTsaltSALTsaltSALTsalt", 2, 64,
			"13dc8a7c13d372c90382822d2dc492f2ed52467fb7828ea86488783f2ef0397f77a9d6f8d4a44412689a4a1b96932ed37122097be944334aa2309ceaeaf71bdd"},
	}
	for _, c := range cases {
		got := hex.EncodeToString(PBKDF2([]byte(c.pw), []byte(c.salt), c.iter, c.n))
		if got != c.want {
			t.Fatalf("%s/%d: got %s", c.pw, c.iter, got)
		}
	}
}

func TestOddLengthsArePrefixesOfLongerOutput(t *testing.T) {
	full := PBKDF2([]byte("pw"), []byte("s"), 3, 64)
	for _, n := range []int{1, 20, 33, 48} {
		got := PBKDF2([]byte("pw"), []byte("s"), 3, n)
		if len(got) != n || hex.EncodeToString(got) != hex.EncodeToString(full[:n]) {
			t.Fatalf("dkLen %d wrong", n)
		}
	}
}

func TestFormat(t *testing.T) {
	enc := HashPassword("hunter2", []byte("0123456789abcdef"), 1000)
	want := "pbkdf2_sha256$1000$MDEyMzQ1Njc4OWFiY2RlZg==$pj4T35D2v4tYmC1sTJ1y5tcMADOdtnQGvuHmyYDQh2g="
	if enc != want {
		t.Fatalf("got %s", enc)
	}
}

func TestVerify(t *testing.T) {
	enc := HashPassword("hunter2", nil, 1000)
	if !VerifyPassword("hunter2", enc) || VerifyPassword("hunter3", enc) || VerifyPassword("", enc) {
		t.Fatal("verify misbehaved")
	}
}

func TestRandomSaltMakesHashesDiffer(t *testing.T) {
	a, b := HashPassword("same", nil, 10), HashPassword("same", nil, 10)
	if a == b || !VerifyPassword("same", a) || !VerifyPassword("same", b) {
		t.Fatal("salts must differ and both hashes must verify")
	}
}

func TestUnicodePasswords(t *testing.T) {
	enc := HashPassword("pässwörd✓", nil, 10)
	if !VerifyPassword("pässwörd✓", enc) {
		t.Fatal("unicode password failed")
	}
}

func TestMalformedHashesNeverPanic(t *testing.T) {
	for _, bad := range []string{"", "garbage", "pbkdf2_sha256$x$y$z", "pbkdf2_sha256$0$AA==$AA==", "md5$1000$AA==$AA==", "pbkdf2_sha256$10$!!$!!", "a$b"} {
		if VerifyPassword("x", bad) {
			t.Fatalf("%q must not verify", bad)
		}
	}
}

func TestNeedsRehash(t *testing.T) {
	enc := HashPassword("x", nil, 1000)
	if !NeedsRehash(enc, 2000) || NeedsRehash(enc, 1000) || !NeedsRehash("garbage", 1) {
		t.Fatal("NeedsRehash misbehaved")
	}
}
