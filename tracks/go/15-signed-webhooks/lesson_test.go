package lesson

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"testing"
)

func reason(t *testing.T, header, body, secret string, now int64) string {
	t.Helper()
	err := VerifyWebhook(secret, header, body, now, 300)
	var we *WebhookError
	if !errors.As(err, &we) {
		t.Fatalf("expected *WebhookError, got %v", err)
	}
	return we.Reason
}

func TestHeaderFormat(t *testing.T) {
	h := hmac.New(sha256.New, []byte("whsec"))
	h.Write([]byte(`1000.{"a":1}`))
	want := fmt.Sprintf("t=1000,v1=%s", hex.EncodeToString(h.Sum(nil)))
	if got := SignWebhook("whsec", 1000, `{"a":1}`); got != want {
		t.Fatalf("got %s want %s", got, want)
	}
}

func TestValidSignaturePasses(t *testing.T) {
	h := SignWebhook("whsec", 1000, "body")
	if err := VerifyWebhook("whsec", h, "body", 1000, 300); err != nil {
		t.Fatal(err)
	}
	if err := VerifyWebhook("whsec", h, "body", 1300, 300); err != nil {
		t.Fatal(err)
	}
}

func TestTamperedBodyOrWrongSecret(t *testing.T) {
	h := SignWebhook("whsec", 1000, "body")
	if r := reason(t, h, "bodY", "whsec", 1000); r != "bad_signature" {
		t.Fatalf("got %s", r)
	}
	if r := reason(t, h, "body", "other", 1000); r != "bad_signature" {
		t.Fatalf("got %s", r)
	}
}

func TestReplayOutsideToleranceIsStaleBothDirections(t *testing.T) {
	h := SignWebhook("whsec", 1000, "body")
	if r := reason(t, h, "body", "whsec", 1301); r != "stale" {
		t.Fatalf("got %s", r)
	}
	if r := reason(t, h, "body", "whsec", 699); r != "stale" {
		t.Fatalf("got %s", r)
	}
	if err := VerifyWebhook("whsec", h, "body", 1301, 400); err != nil {
		t.Fatal(err)
	}
}

func TestRotationAcceptsAnyMatchingSignature(t *testing.T) {
	good := strings.Split(SignWebhook("new", 1000, "b"), "v1=")[1]
	h := "t=1000,v1=" + strings.Repeat("0", 64) + ",v1=" + good + ",extra=1"
	if err := VerifyWebhook("new", h, "b", 1000, 300); err != nil {
		t.Fatal(err)
	}
}

func TestMalformed(t *testing.T) {
	for _, h := range []string{"", "v1=abc", "t=1000", "t=abc,v1=ff", "garbage"} {
		if r := reason(t, h, "{}", "whsec", 1000); r != "malformed" {
			t.Fatalf("%q: got %s", h, r)
		}
	}
}

func TestSignatureCheckedBeforeStaleness(t *testing.T) {
	h := SignWebhook("whsec", 1000, "body")
	if r := reason(t, h, "x", "whsec", 9999); r != "bad_signature" {
		t.Fatalf("got %s", r)
	}
}
