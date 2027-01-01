package lesson

import (
	"encoding/base64"
	"encoding/json"
	"errors"
	"reflect"
	"strings"
	"testing"
)

func b64(v any) string {
	raw, _ := json.Marshal(v)
	return base64.RawURLEncoding.EncodeToString(raw)
}

func reason(t *testing.T, token, secret string, now int64) string {
	t.Helper()
	_, err := Verify(token, secret, now)
	var te *TokenError
	if !errors.As(err, &te) {
		t.Fatalf("expected *TokenError, got %v", err)
	}
	return te.Reason
}

func mustSign(t *testing.T, payload map[string]any, secret string, now, ttl int64) string {
	t.Helper()
	tok, err := Sign(payload, secret, now, ttl)
	if err != nil {
		t.Fatal(err)
	}
	return tok
}

func TestRoundTripAddsExp(t *testing.T) {
	tok := mustSign(t, map[string]any{"sub": "u1"}, "s3cret", 1000, 60)
	got, err := Verify(tok, "s3cret", 1030)
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(got, map[string]any{"sub": "u1", "exp": float64(1060)}) {
		t.Fatalf("got %v", got)
	}
}

func TestShape(t *testing.T) {
	tok := mustSign(t, map[string]any{"sub": "u1"}, "s3cret", 1000, 60)
	parts := strings.Split(tok, ".")
	if len(parts) != 3 || strings.Contains(tok, "=") {
		t.Fatalf("bad shape %q", tok)
	}
	raw, _ := base64.RawURLEncoding.DecodeString(parts[0])
	var h map[string]string
	_ = json.Unmarshal(raw, &h)
	if h["alg"] != "HS256" {
		t.Fatalf("header %v", h)
	}
}

func TestPayloadNotMutated(t *testing.T) {
	p := map[string]any{"sub": "u1"}
	mustSign(t, p, "s", 1, 1)
	if len(p) != 1 {
		t.Fatalf("payload mutated: %v", p)
	}
}

func TestExpiryBoundary(t *testing.T) {
	tok := mustSign(t, map[string]any{}, "s3cret", 1000, 60)
	if _, err := Verify(tok, "s3cret", 1059); err != nil {
		t.Fatal(err)
	}
	if r := reason(t, tok, "s3cret", 1060); r != "expired" {
		t.Fatalf("got %s", r)
	}
}

func TestWrongSecretAndTampering(t *testing.T) {
	tok := mustSign(t, map[string]any{"role": "user"}, "s3cret", 1000, 60)
	if r := reason(t, tok, "other", 1000); r != "bad_signature" {
		t.Fatalf("got %s", r)
	}
	parts := strings.Split(tok, ".")
	forged := parts[0] + "." + b64(map[string]any{"role": "admin", "exp": 9999}) + "." + parts[2]
	if r := reason(t, forged, "s3cret", 1000); r != "bad_signature" {
		t.Fatalf("got %s", r)
	}
}

func TestMalformed(t *testing.T) {
	for _, bad := range []string{"", "a.b", "a.b.c.d", "!!.!!.!!"} {
		if r := reason(t, bad, "s3cret", 1000); r != "malformed" {
			t.Fatalf("%q: got %s", bad, r)
		}
	}
}

func TestAlgNoneRejected(t *testing.T) {
	tok := b64(map[string]any{"alg": "none"}) + "." + b64(map[string]any{"exp": 9999}) + "."
	if r := reason(t, tok, "s3cret", 1000); r != "malformed" {
		t.Fatalf("got %s", r)
	}
}

func TestSignatureCheckedBeforeExpiry(t *testing.T) {
	tok := mustSign(t, map[string]any{}, "s3cret", 0, 1)
	if r := reason(t, tok, "other", 500); r != "bad_signature" {
		t.Fatalf("got %s", r)
	}
}
