package lesson

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

var allowed = []string{"https://app.example.com", "http://localhost:3000"}

const secret = "test-secret"

func hmacHex(session, key string) string {
	m := hmac.New(sha256.New, []byte(key))
	m.Write([]byte(session))
	return hex.EncodeToString(m.Sum(nil))
}

func TestTokenIsHexHMACSHA256OfSessionID(t *testing.T) {
	if got := CSRFToken("sess-1", secret); got != hmacHex("sess-1", secret) {
		t.Fatalf("got %s", got)
	}
	if got := CSRFToken("sess-1", "s3cret"); got != "042198485d24700c47d09a4aa8ab5303aec8814ef6d855c399b3f0e68a8ab890" {
		t.Fatalf("got %s", got)
	}
	if CSRFToken("sess-2", secret) == CSRFToken("sess-1", secret) {
		t.Fatal("tokens of different sessions are equal")
	}
}

func TestVerifyAcceptsOnlyTheTokenOfThatSessionAndSecret(t *testing.T) {
	good := CSRFToken("sess-1", secret)
	if !VerifyCSRFToken("sess-1", good, secret) {
		t.Fatal("good token rejected")
	}
	for name, ok := range map[string]bool{
		"other session": VerifyCSRFToken("sess-2", good, secret),
		"other secret":  VerifyCSRFToken("sess-1", good, "other"),
		"upper case":    VerifyCSRFToken("sess-1", strings.ToUpper(good), secret),
		"truncated":     VerifyCSRFToken("sess-1", good[:len(good)-1], secret),
		"extended":      VerifyCSRFToken("sess-1", good+"0", secret),
		"empty":         VerifyCSRFToken("sess-1", "", secret),
		"non ascii":     VerifyCSRFToken("sess-1", strings.Repeat("é", 32), secret),
	} {
		if ok {
			t.Fatalf("%s accepted", name)
		}
	}
}

func check(method string, kv ...string) (bool, string) {
	h := http.Header{}
	for i := 0; i < len(kv); i += 2 {
		h.Set(kv[i], kv[i+1])
	}
	return CheckProvenance(method, h, allowed)
}

func expect(t *testing.T, label string, ok bool, reason string, wantOK bool, wantReason string) {
	t.Helper()
	if ok != wantOK || reason != wantReason {
		t.Fatalf("%s: got (%v, %q), want (%v, %q)", label, ok, reason, wantOK, wantReason)
	}
}

func TestSafeMethodsPassInAnyCase(t *testing.T) {
	for _, m := range []string{"GET", "HEAD", "OPTIONS", "get"} {
		ok, r := check(m)
		expect(t, m, ok, r, true, "safe_method")
	}
	ok, r := check("GET", "Sec-Fetch-Site", "cross-site")
	expect(t, "GET cross-site", ok, r, true, "safe_method")
}

func TestSecFetchSiteDecidesWhenPresent(t *testing.T) {
	ok, r := check("POST", "Sec-Fetch-Site", "same-origin")
	expect(t, "same-origin", ok, r, true, "fetch_metadata")
	ok, r = check("delete", "Sec-Fetch-Site", "none")
	expect(t, "none", ok, r, true, "fetch_metadata")
	for _, v := range []string{"cross-site", "same-site", ""} {
		ok, r = check("POST", "Sec-Fetch-Site", v)
		expect(t, "site "+v, ok, r, false, "cross_site")
	}
	ok, r = check("POST", "Sec-Fetch-Site", "cross-site", "Origin", "https://app.example.com", "Referer", "https://app.example.com/")
	expect(t, "not rescued", ok, r, false, "cross_site")
}

func TestOriginIsComparedToTheAllowlist(t *testing.T) {
	ok, r := check("POST", "Origin", "https://app.example.com")
	expect(t, "allowed", ok, r, true, "origin")
	ok, r = check("PUT", "Origin", "http://localhost:3000")
	expect(t, "localhost", ok, r, true, "origin")
	for _, o := range []string{
		"https://evil.example", "null", "", "https://app.example.com.evil.example",
		"http://app.example.com", "https://APP.example.com", "https://app.example.com/",
	} {
		ok, r = check("POST", "Origin", o)
		expect(t, o, ok, r, false, "origin_not_allowed")
	}
	ok, r = check("POST", "Origin", "null", "Referer", "https://app.example.com/form")
	expect(t, "null with good referer", ok, r, false, "origin_not_allowed")
}

func TestRefererIsParsedToAnOrigin(t *testing.T) {
	for _, ref := range []string{
		"https://app.example.com/settings?tab=1#x",
		"HTTPS://App.Example.com:443/x",
		"http://localhost:3000/",
	} {
		ok, r := check("POST", "Referer", ref)
		expect(t, ref, ok, r, true, "referer")
	}
	for _, ref := range []string{
		"https://evil.example/",
		"https://app.example.com.evil.example/",
		"https://app.example.com@evil.example/",
		"https://evil.example/https://app.example.com/",
		"https://app.example.com:8443/",
		"http://localhost:3001/",
		"not a url",
		"",
		"ftp://app.example.com/",
		"javascript:alert(1)",
	} {
		ok, r := check("POST", "Referer", ref)
		expect(t, ref, ok, r, false, "referer_not_allowed")
	}
}

func TestNoProvenanceIsRejected(t *testing.T) {
	ok, r := check("POST")
	expect(t, "none", ok, r, false, "no_provenance")
	ok, r = check("PATCH", "Cookie", "sid=abc")
	expect(t, "cookie only", ok, r, false, "no_provenance")
}

var sessions = map[string]string{"abc": "sess-abc", "def": "sess-def"}

func sessionID(r *http.Request) string {
	c, err := r.Cookie("sid")
	if err != nil {
		return ""
	}
	return sessions[c.Value]
}

type harness struct {
	handler http.Handler
	calls   int
	bodies  []string
}

func newHarness(cfg CSRFConfig) *harness {
	h := &harness{}
	cfg.AllowedOrigins = allowed
	h.handler = CSRFProtect(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h.calls++
		b, _ := io.ReadAll(r.Body)
		h.bodies = append(h.bodies, string(b))
		w.Write([]byte("ok"))
	}), cfg)
	return h
}

func protected() *harness { return newHarness(CSRFConfig{Secret: secret, SessionID: sessionID}) }

func (h *harness) send(method, body string, kv ...string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, "/transfer", strings.NewReader(body))
	for i := 0; i < len(kv); i += 2 {
		req.Header.Set(kv[i], kv[i+1])
	}
	rec := httptest.NewRecorder()
	h.handler.ServeHTTP(rec, req)
	return rec
}

func (h *harness) reason(t *testing.T, method, body string, kv ...string) string {
	t.Helper()
	rec := h.send(method, body, kv...)
	if rec.Code != 403 {
		t.Fatalf("status %d body %s", rec.Code, rec.Body)
	}
	b := rec.Body.String()
	const prefix = `{"error":"csrf","reason":"`
	if !strings.HasPrefix(b, prefix) || !strings.HasSuffix(b, `"}`) {
		t.Fatalf("body %s", b)
	}
	return strings.TrimSuffix(strings.TrimPrefix(b, prefix), `"}`)
}

func TestProvenanceOnlyMode(t *testing.T) {
	h := newHarness(CSRFConfig{})
	rec := h.send("POST", "", "Sec-Fetch-Site", "cross-site", "Cookie", "sid=abc")
	if rec.Code != 403 || rec.Header().Get("Content-Type") != "application/json" {
		t.Fatalf("code %d type %q", rec.Code, rec.Header().Get("Content-Type"))
	}
	if rec.Body.String() != `{"error":"csrf","reason":"cross_site"}` {
		t.Fatalf("body %s", rec.Body)
	}
	if h.send("POST", "", "Origin", "null").Code != 403 {
		t.Fatal("null origin accepted")
	}
	if got := h.reason(t, "POST", ""); got != "no_provenance" {
		t.Fatalf("got %s", got)
	}
	if h.calls != 0 {
		t.Fatalf("handler called %d times", h.calls)
	}
	for _, kv := range [][]string{
		{"Sec-Fetch-Site", "same-origin"},
		{"Origin", "https://app.example.com"},
		{"Referer", "https://app.example.com/page"},
	} {
		if rec := h.send("POST", "", kv...); rec.Code != 200 {
			t.Fatalf("%v: %d", kv, rec.Code)
		}
	}
	if h.calls != 3 {
		t.Fatalf("calls %d", h.calls)
	}
}

var sameOrigin = []string{"Sec-Fetch-Site", "same-origin", "Cookie", "sid=abc"}

func with(base []string, kv ...string) []string { return append(append([]string{}, base...), kv...) }

func good() string { return CSRFToken("sess-abc", secret) }

func TestSafeMethodsNeedNoToken(t *testing.T) {
	h := protected()
	if rec := h.send("GET", "", "Cookie", "sid=abc"); rec.Code != 200 {
		t.Fatalf("code %d", rec.Code)
	}
}

func TestTokenRequiredEvenForSameOrigin(t *testing.T) {
	h := protected()
	if got := h.reason(t, "POST", "", sameOrigin...); got != "token_missing" {
		t.Fatalf("got %s", got)
	}
	for _, tok := range []string{"nope", "", CSRFToken("sess-def", secret), CSRFToken("sess-abc", "other")} {
		if got := h.reason(t, "POST", "", with(sameOrigin, "X-CSRF-Token", tok)...); got != "token_invalid" {
			t.Fatalf("%q: %s", tok, got)
		}
	}
	if h.calls != 0 {
		t.Fatal("handler called")
	}
}

func TestTokenFromHeader(t *testing.T) {
	h := protected()
	if rec := h.send("DELETE", "", with(sameOrigin, "X-CSRF-Token", good())...); rec.Code != 200 {
		t.Fatalf("code %d", rec.Code)
	}
}

func TestMissingOrUnknownSessionIsRejected(t *testing.T) {
	h := protected()
	base := []string{"Sec-Fetch-Site", "same-origin", "X-CSRF-Token", good()}
	if got := h.reason(t, "POST", "", base...); got != "session_missing" {
		t.Fatalf("got %s", got)
	}
	if got := h.reason(t, "POST", "", with(base, "Cookie", "sid=unknown")...); got != "session_missing" {
		t.Fatalf("got %s", got)
	}
}

func TestProvenanceIsCheckedBeforeTheToken(t *testing.T) {
	h := protected()
	if got := h.reason(t, "POST", "", "Sec-Fetch-Site", "cross-site", "Cookie", "sid=abc", "X-CSRF-Token", good()); got != "cross_site" {
		t.Fatalf("got %s", got)
	}
}

const formType = "application/x-www-form-urlencoded"

func TestTokenFromFormFieldAndBodyStaysReadable(t *testing.T) {
	h := protected()
	body := "amount=10&_csrf=" + good() + "&to=bob"
	if rec := h.send("POST", body, with(sameOrigin, "Content-Type", formType)...); rec.Code != 200 {
		t.Fatalf("code %d", rec.Code)
	}
	if len(h.bodies) != 1 || h.bodies[0] != body {
		t.Fatalf("bodies %q", h.bodies)
	}
}

func TestFormFieldProblems(t *testing.T) {
	h := protected()
	form := with(sameOrigin, "Content-Type", formType)
	for body, want := range map[string]string{
		"amount=10":   "token_missing",
		"":            "token_missing",
		"_csrf=wrong": "token_invalid",
		"_csrf=":      "token_invalid",
	} {
		if got := h.reason(t, "POST", body, form...); got != want {
			t.Fatalf("%q: got %s want %s", body, got, want)
		}
	}
	asJSON := with(sameOrigin, "Content-Type", "application/json")
	if got := h.reason(t, "POST", `{"_csrf":"`+good()+`"}`, asJSON...); got != "token_missing" {
		t.Fatalf("json: %s", got)
	}
}

func TestHeaderWinsOverFormField(t *testing.T) {
	h := protected()
	hdr := with(sameOrigin, "Content-Type", formType, "X-CSRF-Token", "wrong")
	if got := h.reason(t, "POST", "_csrf="+good(), hdr...); got != "token_invalid" {
		t.Fatalf("got %s", got)
	}
}

func TestOversizedFormBodyGets413(t *testing.T) {
	h := protected()
	body := "_csrf=" + good() + "&pad=" + strings.Repeat("a", 70*1024)
	rec := h.send("POST", body, with(sameOrigin, "Content-Type", formType)...)
	if rec.Code != 413 || rec.Body.String() != `{"error":"body_too_large"}` {
		t.Fatalf("code %d body %.60s", rec.Code, rec.Body)
	}
	if h.calls != 0 {
		t.Fatal("handler called")
	}
}
