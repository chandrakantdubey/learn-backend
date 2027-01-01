package authservice

import (
	"bytes"
	"crypto/hmac"
	"crypto/sha1"
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

const (
	secretKey = "test-secret-0123456789abcdef"
	password  = "correct-horse-1"
	start     = int64(1704110400000) // 2024-01-01T12:00:00Z
	minute    = int64(60_000)
	day       = 24 * 60 * minute
)

// ---- independent TOTP for the tests

func refBase32Decode(t *testing.T, text string) []byte {
	t.Helper()
	const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
	var bits strings.Builder
	for _, c := range strings.TrimRight(text, "=") {
		fmt.Fprintf(&bits, "%05b", strings.IndexRune(alphabet, c))
	}
	s := bits.String()
	var out []byte
	for i := 0; i+8 <= len(s); i += 8 {
		var b byte
		for _, c := range s[i : i+8] {
			b = b<<1 | byte(c-'0')
		}
		out = append(out, b)
	}
	return out
}

func refTOTP(t *testing.T, secretB32 string, timeMs int64) string {
	t.Helper()
	counter := make([]byte, 8)
	binary.BigEndian.PutUint64(counter, uint64(timeMs/30_000))
	mac := hmac.New(sha1.New, refBase32Decode(t, secretB32))
	mac.Write(counter)
	sum := mac.Sum(nil)
	o := sum[19] & 15
	return fmt.Sprintf("%06d", (binary.BigEndian.Uint32(sum[o:o+4])&0x7fffffff)%1_000_000)
}

func b64url(v any) string {
	raw, ok := v.([]byte)
	if !ok {
		raw, _ = json.Marshal(v)
	}
	return base64.RawURLEncoding.EncodeToString(raw)
}

func sign(head, body any, key string) string {
	signing := b64url(head) + "." + b64url(body)
	mac := hmac.New(sha256.New, []byte(key))
	mac.Write([]byte(signing))
	return signing + "." + b64url(mac.Sum(nil))
}

// ---- harness

type mail struct{ To, Subject, Text string }

type outbox struct {
	mu   sync.Mutex
	mail []mail
}

func (o *outbox) Send(to, subject, text string) error {
	o.mu.Lock()
	defer o.mu.Unlock()
	o.mail = append(o.mail, mail{to, subject, text})
	return nil
}

func (o *outbox) all() []mail {
	o.mu.Lock()
	defer o.mu.Unlock()
	return append([]mail(nil), o.mail...)
}

type response struct {
	Status  int
	Headers http.Header
	Text    string
	JSON    map[string]any
}

// errCode returns error.code from an error response.
func (r response) errCode() string {
	e, _ := r.JSON["error"].(map[string]any)
	code, _ := e["code"].(string)
	return code
}

type ctx struct {
	t      *testing.T
	client *http.Client
	base   string
	app    *App
	out    *outbox
	clock  atomic.Int64
}

func boot(t *testing.T) *ctx {
	t.Helper()
	c := &ctx{t: t, out: &outbox{}}
	c.clock.Store(start)
	c.app = NewApp(Options{Mailer: c.out, Now: func() time.Time { return time.UnixMilli(c.clock.Load()) }, Secret: secretKey, PasswordCost: 1024})
	srv := httptest.NewServer(c.app.Handler())
	tr := &http.Transport{DisableKeepAlives: true}
	c.client = &http.Client{Transport: tr, Timeout: 10 * time.Second}
	t.Cleanup(func() { tr.CloseIdleConnections(); srv.CloseClientConnections(); srv.Close() })
	c.base = srv.URL
	return c
}

func (c *ctx) advance(ms int64) { c.clock.Add(ms) }
func (c *ctx) nowMs() int64     { return c.clock.Load() }

// call sends a request. body may be nil, a string (sent as is) or a value (marshaled).
func (c *ctx) call(method, path string, body any, token string, headers ...string) response {
	c.t.Helper()
	var reader io.Reader
	switch b := body.(type) {
	case nil:
	case string:
		reader = strings.NewReader(b)
	default:
		raw, err := json.Marshal(b)
		if err != nil {
			c.t.Fatal(err)
		}
		reader = bytes.NewReader(raw)
	}
	req, err := http.NewRequest(method, c.base+path, reader)
	if err != nil {
		c.t.Fatal(err)
	}
	if reader != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	for i := 0; i+1 < len(headers); i += 2 {
		req.Header.Set(headers[i], headers[i+1])
	}
	res, err := c.client.Do(req)
	if err != nil {
		c.t.Fatalf("%s %s: %v", method, path, err)
	}
	defer res.Body.Close()
	text, err := io.ReadAll(res.Body)
	if err != nil {
		c.t.Fatalf("%s %s: read: %v", method, path, err)
	}
	r := response{Status: res.StatusCode, Headers: res.Header, Text: string(text)}
	_ = json.Unmarshal(text, &r.JSON)
	return r
}

type obj = map[string]any

var tokenRe = regexp.MustCompile(`token=([A-Za-z0-9_-]+)`)

func (c *ctx) tokenFor(to, kind string) string {
	c.t.Helper()
	var last *mail
	all := c.out.all()
	for i := range all {
		if all[i].To == to && (kind == "" || strings.Contains(all[i].Text, kind)) {
			last = &all[i]
		}
	}
	if last == nil {
		c.t.Fatalf("no %s mail for %s", kind, to)
	}
	return tokenRe.FindStringSubmatch(last.Text)[1]
}

type regOpts struct {
	password string
	noVerify bool
	orgName  string
}

func (c *ctx) register(email string, o regOpts) (userID, orgID string) {
	c.t.Helper()
	if o.password == "" {
		o.password = password
	}
	body := obj{"email": email, "password": o.password}
	if o.orgName != "" {
		body["orgName"] = o.orgName
	}
	r := c.call("POST", "/signup", body, "")
	if r.Status != 201 {
		c.t.Fatalf("signup: %d %s", r.Status, r.Text)
	}
	if !o.noVerify {
		v := c.call("POST", "/verify-email", obj{"token": c.tokenFor(strings.ToLower(strings.TrimSpace(email)), "verify-email")}, "")
		if v.Status != 200 {
			c.t.Fatalf("verify: %d %s", v.Status, v.Text)
		}
	}
	return r.JSON["userId"].(string), r.JSON["orgId"].(string)
}

func (c *ctx) login(email, pw string, extra obj) response {
	c.t.Helper()
	body := obj{"email": email, "password": pw}
	for k, v := range extra {
		body[k] = v
	}
	return c.call("POST", "/login", body, "")
}

type person struct {
	c                    *ctx
	email                string
	userID, orgID        string
	accessToken, refresh string
}

func (p *person) call(method, path string, body any) response {
	p.c.t.Helper()
	return p.c.call(method, path, body, p.accessToken)
}

func (c *ctx) user(email string, o regOpts) *person {
	c.t.Helper()
	uid, oid := c.register(email, o)
	r := c.login(email, password, nil)
	if r.Status != 200 {
		c.t.Fatalf("login: %d %s", r.Status, r.Text)
	}
	return &person{c: c, email: email, userID: uid, orgID: oid, accessToken: r.JSON["accessToken"].(string), refresh: r.JSON["refreshToken"].(string)}
}

func eq[T comparable](t *testing.T, got, want T, msg ...any) {
	t.Helper()
	if got != want {
		t.Errorf("%v: got %v, want %v", msg, got, want)
	}
}

func status(t *testing.T, r response, want int, msg ...any) {
	t.Helper()
	if r.Status != want {
		t.Errorf("%v: status %d, want %d (%s)", msg, r.Status, want, r.Text)
	}
}

func code(t *testing.T, r response, want string, msg ...any) {
	t.Helper()
	if r.errCode() != want {
		t.Errorf("%v: error code %q, want %q (%s)", msg, r.errCode(), want, r.Text)
	}
}

func claimsOf(t *testing.T, tok string) map[string]any {
	t.Helper()
	raw, err := base64.RawURLEncoding.DecodeString(strings.Split(tok, ".")[1])
	if err != nil {
		t.Fatal(err)
	}
	var m map[string]any
	if err := json.Unmarshal(raw, &m); err != nil {
		t.Fatal(err)
	}
	return m
}

// ------------------------------------------------------------------ crypto helpers

func TestBase32(t *testing.T) {
	defer guard(t)
	vectors := [][2]string{{"", ""}, {"f", "MY"}, {"fo", "MZXQ"}, {"foo", "MZXW6"}, {"foob", "MZXW6YQ"}, {"fooba", "MZXW6YTB"}, {"foobar", "MZXW6YTBOI"}}
	for _, v := range vectors {
		eq(t, Base32Encode([]byte(v[0])), v[1], v[0])
		dec, err := Base32Decode(v[1])
		if err != nil {
			t.Fatal(err)
		}
		eq(t, string(dec), v[0])
	}
	dec, err := Base32Decode("mzxw 6ytb oi======")
	if err != nil {
		t.Fatal(err)
	}
	eq(t, string(dec), "foobar")
	if _, err := Base32Decode("MZXW1"); err == nil {
		t.Error("expected an error for an invalid character")
	}
	random := make([]byte, 100)
	for i := range random {
		random[i] = byte(i * 37 % 256)
	}
	back, err := Base32Decode(Base32Encode(random))
	if err != nil || !bytes.Equal(back, random) {
		t.Errorf("round trip failed: %v", err)
	}
}

func TestHOTPVectors(t *testing.T) {
	defer guard(t)
	secret := []byte("12345678901234567890")
	expected := []string{"755224", "287082", "359152", "969429", "338314", "254676", "287922", "162583", "399871", "520489"}
	for counter, want := range expected {
		eq(t, HOTP(secret, uint64(counter), 6), want, "counter", counter)
	}
	eq(t, HOTP(secret, 0, 8), "84755224")
	eq(t, len(HOTP(secret, 0, 4)), 4)
}

func TestTOTPVectors(t *testing.T) {
	defer guard(t)
	secret := []byte("12345678901234567890")
	at := func(ms int64, digits int) string { return TOTP(secret, time.UnixMilli(ms), 30, digits) }
	eq(t, at(59_000, 6), "287082")
	eq(t, at(1_111_111_109_000, 6), "081804")
	eq(t, at(1_234_567_890_000, 6), "005924")
	eq(t, at(59_000, 8), "94287082")
	eq(t, at(59_000, 6), at(30_000, 6), "same 30 second step")
	if at(59_000, 6) == at(60_000, 6) {
		t.Error("different steps must differ")
	}
}

// ------------------------------------------------------------------ sign-up and verification

func TestSignupCreatesUserAndOrgAndMailsLink(t *testing.T) {
	defer guard(t)
	c := boot(t)
	r := c.call("POST", "/signup", obj{"email": "  Alice@Example.COM ", "password": password}, "")
	status(t, r, 201)
	if r.JSON["userId"] == nil || r.JSON["orgId"] == nil {
		t.Errorf("missing ids: %s", r.Text)
	}
	if regexp.MustCompile(`(?i)password|hash`).MatchString(r.Text) {
		t.Errorf("response mentions password or hash: %s", r.Text)
	}
	out := c.out.all()
	eq(t, len(out), 1)
	eq(t, out[0].To, "alice@example.com")
	if !regexp.MustCompile(`https://app\.example\.com/verify-email\?token=[A-Za-z0-9_-]{43}`).MatchString(out[0].Text) {
		t.Errorf("mail text: %q", out[0].Text)
	}
	if out[0].Subject == "" {
		t.Error("empty subject")
	}
}

func TestSignupValidationAndDuplicates(t *testing.T) {
	defer guard(t)
	c := boot(t)
	bad := []obj{{}, {"email": "nope", "password": password}, {"email": "a@b", "password": password}, {"email": "a@example.com", "password": "short"},
		{"email": "a@example.com", "password": strings.Repeat("x", 129)}, {"email": "a@example.com"}, {"email": 5, "password": password},
		{"email": "a@example.com", "password": password, "orgName": ""}}
	for _, body := range bad {
		r := c.call("POST", "/signup", body, "")
		status(t, r, 400, body)
		code(t, r, "validation_failed", body)
	}
	c.register("dup@example.com", regOpts{})
	again := c.call("POST", "/signup", obj{"email": "DUP@example.com", "password": password}, "")
	status(t, again, 409)
	code(t, again, "email_taken")
}

func TestFirstOrgDefaultsItsNameAndCanBeNamed(t *testing.T) {
	defer guard(t)
	c := boot(t)
	a := c.user("alice@example.com", regOpts{})
	b := c.user("bob@example.com", regOpts{orgName: "Bobcorp"})
	orgOf := func(p *person) obj { return p.call("GET", "/me", nil).JSON["orgs"].([]any)[0].(obj) }
	oa, ob := orgOf(a), orgOf(b)
	eq(t, fmt.Sprintf("%v %v %v %v", oa["name"], oa["role"], ob["name"], ob["role"]), "alice's workspace owner Bobcorp owner")
}

func TestLoginRequiresVerifiedEmailAndLinkVerifiesOnce(t *testing.T) {
	defer guard(t)
	c := boot(t)
	c.register("v@example.com", regOpts{noVerify: true})
	early := c.login("v@example.com", password, nil)
	status(t, early, 403)
	code(t, early, "email_not_verified")
	tok := c.tokenFor("v@example.com", "")
	r := c.call("POST", "/verify-email", obj{"token": tok}, "")
	eq(t, r.Text, `{"verified":true}`)
	status(t, c.login("v@example.com", password, nil), 200)
	again := c.call("POST", "/verify-email", obj{"token": tok}, "")
	status(t, again, 400)
	code(t, again, "invalid_token")
}

func TestWrongPasswordOnUnverifiedAccountIsInvalidCredentials(t *testing.T) {
	defer guard(t)
	c := boot(t)
	c.register("v@example.com", regOpts{noVerify: true})
	code(t, c.login("v@example.com", "wrong-password-1", nil), "invalid_credentials")
}

func TestVerificationTokensExpireAndResendInvalidatesOlder(t *testing.T) {
	defer guard(t)
	c := boot(t)
	c.register("v@example.com", regOpts{noVerify: true})
	first := c.tokenFor("v@example.com", "")
	c.advance(24*60*minute + 1000)
	status(t, c.call("POST", "/verify-email", obj{"token": first}, ""), 400)
	status(t, c.call("POST", "/verify-email/resend", obj{"email": "v@example.com"}, ""), 202)
	second := c.tokenFor("v@example.com", "")
	if first == second {
		t.Error("resend must issue a new token")
	}
	status(t, c.call("POST", "/verify-email", obj{"token": second}, ""), 200)
	status(t, c.call("POST", "/verify-email", obj{"token": first}, ""), 400)
}

func TestResendNeverRevealsAccountsAndSkipsVerifiedUsers(t *testing.T) {
	defer guard(t)
	c := boot(t)
	c.register("done@example.com", regOpts{})
	before := len(c.out.all())
	for _, email := range []string{"done@example.com", "ghost@example.com"} {
		status(t, c.call("POST", "/verify-email/resend", obj{"email": email}, ""), 202)
	}
	eq(t, len(c.out.all()), before)
}

// ------------------------------------------------------------------ login and lockout

func TestLoginReturnsBearerPairAndMeWorks(t *testing.T) {
	defer guard(t)
	c := boot(t)
	c.register("a@example.com", regOpts{})
	r := c.login("A@Example.com", password, nil)
	status(t, r, 200)
	eq(t, r.JSON["tokenType"], any("Bearer"))
	eq(t, r.JSON["expiresIn"], any(float64(900)))
	if !regexp.MustCompile(`^rt_[A-Za-z0-9_-]{43}$`).MatchString(r.JSON["refreshToken"].(string)) {
		t.Errorf("refresh token format: %v", r.JSON["refreshToken"])
	}
	claims := claimsOf(t, r.JSON["accessToken"].(string))
	eq(t, claims["typ"], any("access"))
	eq(t, claims["exp"].(float64)-claims["iat"].(float64), 900.0)
	eq(t, claims["iat"].(float64), float64(start/1000))
	eq(t, r.Headers.Get("Cache-Control"), "no-store")
	me := c.call("GET", "/me", nil, r.JSON["accessToken"].(string))
	status(t, me, 200)
	eq(t, fmt.Sprintf("%v %v %v", me.JSON["email"], me.JSON["emailVerified"], me.JSON["totpEnabled"]), "a@example.com true false")
}

func TestIdenticalResponsesForUnknownUsersAndWrongPasswords(t *testing.T) {
	defer guard(t)
	c := boot(t)
	c.register("a@example.com", regOpts{})
	wrong := c.login("a@example.com", "not-the-password", nil)
	unknown := c.login("ghost@example.com", password, nil)
	status(t, wrong, 401)
	status(t, unknown, 401)
	eq(t, wrong.Text, unknown.Text)
	code(t, wrong, "invalid_credentials")
	for _, body := range []obj{{}, {"email": "a@example.com"}, {"password": password}, {"email": 5, "password": 5}} {
		status(t, c.call("POST", "/login", body, ""), 401, body)
	}
}

func TestLockoutFiveFailuresLockForFifteenMinutes(t *testing.T) {
	defer guard(t)
	c := boot(t)
	c.register("a@example.com", regOpts{})
	for i := 1; i <= 5; i++ {
		status(t, c.login("a@example.com", "wrong-password-1", nil), 401, "attempt", i)
	}
	locked := c.login("a@example.com", password, nil)
	status(t, locked, 429)
	code(t, locked, "account_locked")
	eq(t, locked.Headers.Get("Retry-After"), "900")
	c.advance(14 * minute)
	still := c.login("a@example.com", password, nil)
	status(t, still, 429)
	eq(t, still.Headers.Get("Retry-After"), "60")
	c.advance(minute)
	status(t, c.login("a@example.com", password, nil), 200)
}

func TestLockoutSuccessResetsCounterUnknownEmailsNeverLock(t *testing.T) {
	defer guard(t)
	c := boot(t)
	c.register("a@example.com", regOpts{})
	for i := 0; i < 4; i++ {
		c.login("a@example.com", "wrong-password-1", nil)
	}
	status(t, c.login("a@example.com", password, nil), 200)
	for i := 0; i < 4; i++ {
		c.login("a@example.com", "wrong-password-1", nil)
	}
	status(t, c.login("a@example.com", password, nil), 200)
	for i := 0; i < 12; i++ {
		status(t, c.login("ghost@example.com", password, nil), 401)
	}
}

// ------------------------------------------------------------------ tokens and sessions

func TestAccessTokensExpireAfterFifteenMinutes(t *testing.T) {
	defer guard(t)
	c := boot(t)
	a := c.user("a@example.com", regOpts{})
	c.advance(899_000)
	status(t, c.call("GET", "/me", nil, a.accessToken), 200)
	c.advance(1000)
	r := c.call("GET", "/me", nil, a.accessToken)
	status(t, r, 401)
	code(t, r, "unauthenticated")
}

func TestForgedTamperedAndForeignTokensAreRejected(t *testing.T) {
	defer guard(t)
	c := boot(t)
	a := c.user("a@example.com", regOpts{})
	parts := strings.Split(a.accessToken, ".")
	h, p, s := parts[0], parts[1], parts[2]
	claims := claimsOf(t, a.accessToken)
	with := func(k string, v any) obj {
		m := obj{}
		for key, val := range claims {
			m[key] = val
		}
		m[k] = v
		return m
	}
	head := obj{"alg": "HS256", "typ": "JWT"}
	flip := "AA"
	if strings.HasSuffix(s, "AA") {
		flip = "BB"
	}
	tokens := map[string]string{
		"flipped signature":                   h + "." + p + "." + s[:len(s)-2] + flip,
		"payload swapped":                     h + "." + b64url(with("sub", "someone-else")) + "." + s,
		"alg none":                            b64url(obj{"alg": "none"}) + "." + p + ".",
		"wrong secret":                        sign(head, claims, "another-secret"),
		"valid signature but unknown session": sign(head, with("sid", "no-such-session"), secretKey),
		"wrong typ":                           sign(head, with("typ", "refresh"), secretKey),
		"garbage":                             "not.a.jwt",
		"empty":                               "",
	}
	for label, tok := range tokens {
		status(t, c.call("GET", "/me", nil, tok), 401, label)
	}
	status(t, c.call("GET", "/me", nil, ""), 401)
	status(t, c.call("GET", "/me", nil, "", "Authorization", "Basic abc"), 401)
	status(t, c.call("GET", "/me", nil, "", "Authorization", "Bearer"+a.accessToken), 401)
}

func TestRefreshRotatesTokens(t *testing.T) {
	defer guard(t)
	c := boot(t)
	a := c.user("a@example.com", regOpts{})
	r := c.call("POST", "/token/refresh", obj{"refreshToken": a.refresh}, "")
	status(t, r, 200)
	if r.JSON["refreshToken"] == a.refresh {
		t.Error("refresh token must rotate")
	}
	status(t, c.call("GET", "/me", nil, r.JSON["accessToken"].(string)), 200)
	status(t, c.call("POST", "/token/refresh", obj{"refreshToken": r.JSON["refreshToken"]}, ""), 200)
}

func TestRefreshReuseIsDetectedAndRevokesTheSession(t *testing.T) {
	defer guard(t)
	c := boot(t)
	a := c.user("a@example.com", regOpts{})
	second := c.call("POST", "/token/refresh", obj{"refreshToken": a.refresh}, "").JSON
	replay := c.call("POST", "/token/refresh", obj{"refreshToken": a.refresh}, "")
	status(t, replay, 401)
	code(t, replay, "refresh_reuse_detected")
	afterwards := c.call("POST", "/token/refresh", obj{"refreshToken": second["refreshToken"]}, "")
	status(t, afterwards, 401)
	code(t, afterwards, "invalid_refresh_token")
	status(t, c.call("GET", "/me", nil, second["accessToken"].(string)), 401)
	status(t, c.call("GET", "/me", nil, a.accessToken), 401)
}

func TestRefreshTokensExpireAfterThirtyDaysUnknownRejected(t *testing.T) {
	defer guard(t)
	c := boot(t)
	a := c.user("a@example.com", regOpts{})
	for _, body := range []obj{{"refreshToken": "rt_unknown"}, {"refreshToken": ""}, {}, {"refreshToken": 42}} {
		code(t, c.call("POST", "/token/refresh", body, ""), "invalid_refresh_token", body)
	}
	c.advance(30*day + 1000)
	r := c.call("POST", "/token/refresh", obj{"refreshToken": a.refresh}, "")
	status(t, r, 401)
	code(t, r, "invalid_refresh_token")
}

func TestLogoutEndsOnlyThatSessionImmediately(t *testing.T) {
	defer guard(t)
	c := boot(t)
	c.register("a@example.com", regOpts{})
	one := c.login("a@example.com", password, nil).JSON
	two := c.login("a@example.com", password, nil).JSON
	status(t, c.call("POST", "/logout", nil, one["accessToken"].(string)), 204)
	status(t, c.call("GET", "/me", nil, one["accessToken"].(string)), 401)
	status(t, c.call("POST", "/token/refresh", obj{"refreshToken": one["refreshToken"]}, ""), 401)
	status(t, c.call("GET", "/me", nil, two["accessToken"].(string)), 200)
	status(t, c.call("POST", "/logout", nil, ""), 401)
}

// ------------------------------------------------------------------ password reset

func TestForgotAnswers202ForEveryoneAndMailsOnlyRealAccounts(t *testing.T) {
	defer guard(t)
	c := boot(t)
	c.register("a@example.com", regOpts{})
	before := len(c.out.all())
	known := c.call("POST", "/password/forgot", obj{"email": "A@example.com"}, "")
	unknown := c.call("POST", "/password/forgot", obj{"email": "ghost@example.com"}, "")
	status(t, known, 202)
	status(t, unknown, 202)
	eq(t, known.Text, unknown.Text)
	out := c.out.all()
	eq(t, len(out), before+1)
	if !strings.Contains(out[len(out)-1].Text, "/reset-password?token=") {
		t.Errorf("mail text: %q", out[len(out)-1].Text)
	}
	status(t, c.call("POST", "/password/forgot", obj{}, ""), 202)
}

func TestResetChangesPasswordRevokesSessionsAndWorksOnce(t *testing.T) {
	defer guard(t)
	c := boot(t)
	a := c.user("a@example.com", regOpts{})
	c.call("POST", "/password/forgot", obj{"email": "a@example.com"}, "")
	tok := c.tokenFor("a@example.com", "reset-password")
	status(t, c.call("POST", "/password/reset", obj{"token": tok, "password": "a-brand-new-pass-2"}, ""), 200)
	status(t, c.login("a@example.com", password, nil), 401)
	status(t, c.login("a@example.com", "a-brand-new-pass-2", nil), 200)
	status(t, c.call("GET", "/me", nil, a.accessToken), 401, "old sessions are revoked")
	status(t, c.call("POST", "/token/refresh", obj{"refreshToken": a.refresh}, ""), 401)
	code(t, c.call("POST", "/password/reset", obj{"token": tok, "password": "yet-another-pass-3"}, ""), "invalid_token")
}

func TestWeakNewPasswordDoesNotSpendTheToken(t *testing.T) {
	defer guard(t)
	c := boot(t)
	c.register("a@example.com", regOpts{})
	c.call("POST", "/password/forgot", obj{"email": "a@example.com"}, "")
	tok := c.tokenFor("a@example.com", "reset-password")
	weak := c.call("POST", "/password/reset", obj{"token": tok, "password": "short"}, "")
	status(t, weak, 400)
	code(t, weak, "validation_failed")
	status(t, c.call("POST", "/password/reset", obj{"token": tok, "password": "long-enough-password-4"}, ""), 200)
	status(t, c.login("a@example.com", "long-enough-password-4", nil), 200)
}

func TestResetTokensExpireAndNewerRequestReplacesOlder(t *testing.T) {
	defer guard(t)
	c := boot(t)
	c.register("a@example.com", regOpts{})
	c.call("POST", "/password/forgot", obj{"email": "a@example.com"}, "")
	first := c.tokenFor("a@example.com", "reset-password")
	c.call("POST", "/password/forgot", obj{"email": "a@example.com"}, "")
	second := c.tokenFor("a@example.com", "reset-password")
	status(t, c.call("POST", "/password/reset", obj{"token": first, "password": "long-enough-password-4"}, ""), 400)
	c.advance(61 * minute)
	status(t, c.call("POST", "/password/reset", obj{"token": second, "password": "long-enough-password-4"}, ""), 400)
}

func TestResetAlsoClearsALockout(t *testing.T) {
	defer guard(t)
	c := boot(t)
	c.register("a@example.com", regOpts{})
	for i := 0; i < 5; i++ {
		c.login("a@example.com", "wrong-password-1", nil)
	}
	status(t, c.login("a@example.com", password, nil), 429)
	c.call("POST", "/password/forgot", obj{"email": "a@example.com"}, "")
	c.call("POST", "/password/reset", obj{"token": c.tokenFor("a@example.com", "reset-password"), "password": "long-enough-password-4"}, "")
	status(t, c.login("a@example.com", "long-enough-password-4", nil), 200)
}

// ------------------------------------------------------------------ two-factor authentication

func enable2FA(t *testing.T, a *person, c *ctx) string {
	t.Helper()
	setup := a.call("POST", "/2fa/setup", nil)
	if setup.Status != 200 {
		t.Fatalf("setup: %d %s", setup.Status, setup.Text)
	}
	secret := setup.JSON["secret"].(string)
	enabled := a.call("POST", "/2fa/enable", obj{"code": refTOTP(t, secret, c.nowMs())})
	if enabled.Status != 200 {
		t.Fatalf("enable: %d %s", enabled.Status, enabled.Text)
	}
	return secret
}

func TestTwoFactorSetupReturnsBase32SecretAndOtpauthURL(t *testing.T) {
	defer guard(t)
	c := boot(t)
	a := c.user("alice@example.com", regOpts{})
	r := a.call("POST", "/2fa/setup", nil)
	status(t, r, 200)
	secret := r.JSON["secret"].(string)
	if !regexp.MustCompile(`^[A-Z2-7]{32}$`).MatchString(secret) {
		t.Errorf("secret format: %q", secret)
	}
	eq(t, r.JSON["otpauthUrl"].(string), "otpauth://totp/Acme:alice%40example.com?secret="+secret+"&issuer=Acme")
	eq(t, a.call("GET", "/me", nil).JSON["totpEnabled"], any(false))
}

func TestTwoFactorMustBeProvenBeforeItIsEnabled(t *testing.T) {
	defer guard(t)
	c := boot(t)
	a := c.user("a@example.com", regOpts{})
	secret := a.call("POST", "/2fa/setup", nil).JSON["secret"].(string)
	for _, body := range []obj{{"code": "000000"}, {"code": "12345"}, {"code": "abcdef"}, {}, {"code": 123456}} {
		r := a.call("POST", "/2fa/enable", body)
		status(t, r, 400, body)
		code(t, r, "invalid_totp", body)
	}
	status(t, c.login("a@example.com", password, nil), 200, "not enabled yet")
	status(t, a.call("POST", "/2fa/enable", obj{"code": refTOTP(t, secret, c.nowMs())}), 200)
	eq(t, a.call("GET", "/me", nil).JSON["totpEnabled"], any(true))
	status(t, a.call("POST", "/2fa/setup", nil), 409)
}

func TestLoginNeedsAValidOneTimeCode(t *testing.T) {
	defer guard(t)
	c := boot(t)
	a := c.user("a@example.com", regOpts{})
	secret := enable2FA(t, a, c)
	missing := c.login("a@example.com", password, nil)
	status(t, missing, 401)
	code(t, missing, "totp_required")
	c.advance(30_000)
	code(t, c.login("a@example.com", password, obj{"totp": "000000"}), "invalid_totp")
	status(t, c.login("a@example.com", password, obj{"totp": refTOTP(t, secret, c.nowMs())}), 200)
}

func TestOneTimeCodeCannotBeReplayedAndSkewIsTolerated(t *testing.T) {
	defer guard(t)
	c := boot(t)
	a := c.user("a@example.com", regOpts{})
	secret := enable2FA(t, a, c)
	withCode := func(ms int64) response {
		return c.login("a@example.com", password, obj{"totp": refTOTP(t, secret, ms)})
	}
	code(t, withCode(c.nowMs()), "invalid_totp", "the code used to enable cannot log in")

	c.advance(30_000)
	used := refTOTP(t, secret, c.nowMs())
	status(t, c.login("a@example.com", password, obj{"totp": used}), 200)
	code(t, c.login("a@example.com", password, obj{"totp": used}), "invalid_totp", "replay")

	c.advance(30_000 * 4)
	status(t, withCode(c.nowMs()-30_000), 200, "previous step is within the window")
	c.advance(30_000 * 6)
	code(t, withCode(c.nowMs()-60_000), "invalid_totp", "two steps old")
	status(t, withCode(c.nowMs()+30_000), 200, "next step is within the window")
}

func TestWrongOneTimeCodesCountTowardTheLockout(t *testing.T) {
	defer guard(t)
	c := boot(t)
	a := c.user("a@example.com", regOpts{})
	enable2FA(t, a, c)
	c.advance(30_000)
	for i := 0; i < 5; i++ {
		status(t, c.login("a@example.com", password, obj{"totp": "000000"}), 401)
	}
	status(t, c.login("a@example.com", password, obj{"totp": "000000"}), 429)
}

func TestDisablingTwoFactorNeedsPasswordAndValidCode(t *testing.T) {
	defer guard(t)
	c := boot(t)
	a := c.user("a@example.com", regOpts{})
	secret := enable2FA(t, a, c)
	c.advance(30_000)
	good := refTOTP(t, secret, c.nowMs())
	status(t, a.call("POST", "/2fa/disable", obj{"password": "wrong-password-1", "code": good}), 401)
	status(t, a.call("POST", "/2fa/disable", obj{"password": password, "code": "000000"}), 400)
	eq(t, a.call("POST", "/2fa/disable", obj{"password": password, "code": good}).Text, `{"enabled":false}`)
	status(t, c.login("a@example.com", password, nil), 200)
}

// ------------------------------------------------------------------ API keys

func TestAPIKeysShownOnceUsableAndListedWithoutSecret(t *testing.T) {
	defer guard(t)
	c := boot(t)
	a := c.user("a@example.com", regOpts{})
	created := a.call("POST", "/api-keys", obj{"name": "ci"})
	status(t, created, 201)
	key := created.JSON["key"].(string)
	if !regexp.MustCompile(`^sk_live_[0-9a-f]{8}_[A-Za-z0-9_-]{43}$`).MatchString(key) {
		t.Errorf("key format: %q", key)
	}
	eq(t, created.JSON["prefix"].(string), key[8:16])
	me := c.call("GET", "/me", nil, key)
	status(t, me, 200)
	eq(t, me.JSON["email"].(string), "a@example.com")
	c.advance(5000)
	c.call("GET", "/me", nil, key)
	list := a.call("GET", "/api-keys", nil)
	status(t, list, 200)
	data := list.JSON["data"].([]any)
	eq(t, len(data), 1)
	item := data[0].(obj)
	eq(t, fmt.Sprint(item["id"], item["name"], item["prefix"], int64(item["lastUsedAt"].(float64))), fmt.Sprint(created.JSON["id"], "ci", created.JSON["prefix"], c.nowMs()))
	if regexp.MustCompile(`sk_live_[0-9a-f]{8}_[A-Za-z0-9_-]{20}`).MatchString(list.Text) {
		t.Errorf("list leaks the key: %s", list.Text)
	}
	status(t, a.call("POST", "/api-keys", obj{}), 400)
}

func TestAPIKeysCannotManageCredentialsRevokedAndInvalidRejected(t *testing.T) {
	defer guard(t)
	c := boot(t)
	a := c.user("a@example.com", regOpts{})
	key := a.call("POST", "/api-keys", obj{"name": "ci"}).JSON
	raw := key["key"].(string)
	for _, mp := range [][2]string{{"POST", "/api-keys"}, {"GET", "/api-keys"}, {"POST", "/logout"}, {"POST", "/2fa/setup"}} {
		var body any
		if mp[0] == "POST" {
			body = obj{"name": "x"}
		}
		status(t, c.call(mp[0], mp[1], body, raw), 401, mp)
	}
	status(t, c.call("GET", "/me", nil, raw+"x"), 401)
	status(t, c.call("GET", "/me", nil, "sk_live_deadbeef_nothing"), 401)
	status(t, a.call("DELETE", "/api-keys/"+key["id"].(string), nil), 204)
	status(t, c.call("GET", "/me", nil, raw), 401)
	status(t, a.call("DELETE", "/api-keys/"+key["id"].(string), nil), 404)
	eq(t, a.call("GET", "/api-keys", nil).Text, `{"data":[]}`)
}

func TestAPIKeysArePrivateToTheirOwner(t *testing.T) {
	defer guard(t)
	c := boot(t)
	a := c.user("a@example.com", regOpts{})
	b := c.user("b@example.com", regOpts{})
	key := a.call("POST", "/api-keys", obj{"name": "ci"}).JSON
	status(t, b.call("DELETE", "/api-keys/"+key["id"].(string), nil), 404)
	eq(t, c.call("GET", "/me", nil, key["key"].(string)).JSON["email"].(string), "a@example.com")
	eq(t, b.call("GET", "/api-keys", nil).Text, `{"data":[]}`)
}

// ------------------------------------------------------------------ organizations and roles

func TestOrganizationsCreateListAndTenantIsolation(t *testing.T) {
	defer guard(t)
	c := boot(t)
	a := c.user("a@example.com", regOpts{})
	b := c.user("b@example.com", regOpts{})
	created := a.call("POST", "/orgs", obj{"name": "Acme Inc"})
	status(t, created, 201)
	eq(t, fmt.Sprintf("%v %v", created.JSON["name"], created.JSON["role"]), "Acme Inc owner")
	eq(t, len(a.call("GET", "/orgs", nil).JSON["data"].([]any)), 2)
	status(t, a.call("POST", "/orgs", obj{"name": ""}), 400)
	oid := created.JSON["id"].(string)
	cases := []struct {
		method, path string
		body         any
	}{
		{"GET", "/orgs/" + oid + "/members", nil},
		{"POST", "/orgs/" + oid + "/members", obj{"email": "b@example.com"}},
		{"PATCH", "/orgs/" + oid + "/members/" + a.userID, obj{"role": "admin"}},
		{"DELETE", "/orgs/" + oid + "/members/" + a.userID, nil},
		{"GET", "/orgs/not-a-real-id/members", nil},
	}
	for _, tc := range cases {
		status(t, b.call(tc.method, tc.path, tc.body), 404, tc.method, tc.path)
	}
	status(t, c.call("GET", "/orgs/"+oid+"/members", nil, ""), 401)
}

type team struct {
	c                                  *ctx
	owner, admin, member, other, fresh *person
	orgID                              string
}

func (tm *team) add(who *person, email, role string) response {
	body := obj{"email": email}
	if role != "" {
		body["role"] = role
	}
	return who.call("POST", "/orgs/"+tm.orgID+"/members", body)
}

func newTeam(t *testing.T) *team {
	t.Helper()
	c := boot(t)
	tm := &team{c: c, owner: c.user("owner@example.com", regOpts{orgName: "Team"})}
	tm.admin = c.user("admin@example.com", regOpts{})
	tm.member = c.user("member@example.com", regOpts{})
	tm.other = c.user("other@example.com", regOpts{})
	tm.fresh = c.user("fresh@example.com", regOpts{})
	tm.orgID = tm.owner.orgID
	status(t, tm.add(tm.owner, "admin@example.com", "admin"), 201)
	status(t, tm.add(tm.owner, "member@example.com", ""), 201)
	return tm
}

func TestMembersListingIsAvailableToEveryMember(t *testing.T) {
	defer guard(t)
	tm := newTeam(t)
	r := tm.member.call("GET", "/orgs/"+tm.orgID+"/members", nil)
	status(t, r, 200)
	var got []string
	for _, m := range r.JSON["data"].([]any) {
		got = append(got, fmt.Sprint(m.(obj)["email"], ":", m.(obj)["role"]))
	}
	eq(t, strings.Join(got, ","), "admin@example.com:admin,member@example.com:member,owner@example.com:owner")
	eq(t, len(tm.owner.call("GET", "/orgs/"+tm.orgID+"/members", nil).JSON["data"].([]any)), 3)
}

func TestMembersWhoMayAddWhom(t *testing.T) {
	defer guard(t)
	tm := newTeam(t)
	status(t, tm.add(tm.member, "other@example.com", ""), 403, "members cannot add")
	status(t, tm.add(tm.admin, "other@example.com", ""), 201, "admins add members")
	status(t, tm.add(tm.admin, "fresh@example.com", "admin"), 403, "only the owner adds admins")
	status(t, tm.add(tm.owner, "fresh@example.com", "owner"), 400)
	status(t, tm.add(tm.owner, "fresh@example.com", "wizard"), 400)
	code(t, tm.add(tm.owner, "ghost@example.com", ""), "user_not_found")
	status(t, tm.add(tm.owner, "member@example.com", ""), 409)
	status(t, tm.add(tm.owner, "fresh@example.com", "admin"), 201)
	status(t, tm.fresh.call("GET", "/orgs/"+tm.orgID+"/members", nil), 200)
	status(t, tm.other.call("GET", "/orgs/"+tm.orgID+"/members", nil), 200)
}

func TestMembersOnlyTheOwnerChangesRolesAndNeverTheOwners(t *testing.T) {
	defer guard(t)
	tm := newTeam(t)
	patch := func(who *person, id, role string) response {
		return who.call("PATCH", "/orgs/"+tm.orgID+"/members/"+id, obj{"role": role})
	}
	status(t, patch(tm.admin, tm.member.userID, "admin"), 403)
	status(t, patch(tm.member, tm.member.userID, "admin"), 403)
	eq(t, patch(tm.owner, tm.member.userID, "admin").Text, `{"role":"admin","userId":"`+tm.member.userID+`"}`)
	code(t, patch(tm.owner, tm.owner.userID, "member"), "cannot_change_owner")
	status(t, patch(tm.owner, tm.member.userID, "owner"), 400)
	status(t, patch(tm.owner, tm.other.userID, "admin"), 404, "not a member")
	for _, m := range tm.member.call("GET", "/orgs/"+tm.orgID+"/members", nil).JSON["data"].([]any) {
		if m.(obj)["userId"] == tm.member.userID {
			eq(t, m.(obj)["role"].(string), "admin")
		}
	}
}

func TestMembersRemovalRules(t *testing.T) {
	defer guard(t)
	tm := newTeam(t)
	tm.add(tm.owner, "other@example.com", "admin")
	remove := func(who *person, id string) response {
		return who.call("DELETE", "/orgs/"+tm.orgID+"/members/"+id, nil)
	}
	status(t, remove(tm.member, tm.other.userID), 403, "members cannot remove others")
	status(t, remove(tm.admin, tm.owner.userID), 403, "nobody removes the owner")
	status(t, remove(tm.admin, tm.other.userID), 403, "admins cannot remove admins")
	status(t, remove(tm.owner, "nobody"), 404)
	status(t, remove(tm.admin, tm.member.userID), 204, "admins remove members")
	status(t, tm.member.call("GET", "/orgs/"+tm.orgID+"/members", nil), 404, "removed members lose access")
	code(t, remove(tm.owner, tm.owner.userID), "owner_cannot_leave")
	status(t, remove(tm.other, tm.other.userID), 204, "anyone may leave")
	status(t, remove(tm.owner, tm.admin.userID), 204, "the owner removes admins")
	eq(t, len(tm.owner.call("GET", "/orgs/"+tm.orgID+"/members", nil).JSON["data"].([]any)), 1)
}

func TestAPIKeysCarryTheirOwnersOrganizationPermissions(t *testing.T) {
	defer guard(t)
	tm := newTeam(t)
	memberKey := tm.member.call("POST", "/api-keys", obj{"name": "bot"}).JSON["key"].(string)
	ownerKey := tm.owner.call("POST", "/api-keys", obj{"name": "bot"}).JSON["key"].(string)
	path := "/orgs/" + tm.orgID + "/members"
	status(t, tm.c.call("GET", path, nil, memberKey), 200)
	status(t, tm.c.call("POST", path, obj{"email": "other@example.com"}, memberKey), 403)
	status(t, tm.c.call("POST", path, obj{"email": "other@example.com"}, ownerKey), 201)
}

// ------------------------------------------------------------------ HTTP behavior and secrets at rest

func TestHTTPUnknownRoutesWrongMethodsBadBodies(t *testing.T) {
	defer guard(t)
	c := boot(t)
	status(t, c.call("GET", "/nope", nil, ""), 404)
	wrong := c.call("GET", "/login", nil, "")
	status(t, wrong, 405)
	if !strings.Contains(wrong.Headers.Get("Allow"), "POST") {
		t.Errorf("Allow: %q", wrong.Headers.Get("Allow"))
	}
	bad := c.call("POST", "/login", "{not json", "")
	status(t, bad, 400)
	code(t, bad, "invalid_json")
	big := c.call("POST", "/signup", obj{"email": "a@example.com", "password": password, "pad": strings.Repeat("x", 120_000)}, "")
	status(t, big, 413)
	status(t, c.call("POST", "/login", nil, ""), 401, "an empty body is just missing credentials")
}

func TestErrorsNeverLeakInternals(t *testing.T) {
	defer guard(t)
	c := boot(t)
	responses := []response{
		c.call("POST", "/token/refresh", obj{"refreshToken": "' OR 1=1 --"}, ""),
		c.call("POST", "/login", obj{"email": "x' OR '1'='1", "password": password}, ""),
		c.call("GET", "/orgs/%27%22/members", nil, "x"),
	}
	leak := regexp.MustCompile(`(?i)sqlite|stack|goroutine|panic|\.go`)
	for _, r := range responses {
		if r.Status < 400 || r.Status >= 500 {
			t.Errorf("status %d: %s", r.Status, r.Text)
		}
		if leak.MatchString(r.Text) {
			t.Errorf("response leaks internals: %s", r.Text)
		}
	}
}

func TestSecretsAtRestAreNeverStoredInPlaintext(t *testing.T) {
	defer guard(t)
	c := boot(t)
	pw := "plaintext-canary-password-9"
	c.register("canary@example.com", regOpts{password: pw})
	verifyToken := c.tokenFor("canary@example.com", "verify-email")
	tokens := c.login("canary@example.com", pw, nil).JSON
	key := c.call("POST", "/api-keys", obj{"name": "k"}, tokens["accessToken"].(string)).JSON["key"].(string)
	c.call("POST", "/password/forgot", obj{"email": "canary@example.com"}, "")
	resetToken := c.tokenFor("canary@example.com", "reset-password")
	rotated := c.call("POST", "/token/refresh", obj{"refreshToken": tokens["refreshToken"]}, "").JSON
	everything := c.app.Dump()
	secrets := map[string]string{
		"password": pw, "verifyToken": verifyToken, "resetToken": resetToken, "key": key,
		"refresh1": tokens["refreshToken"].(string), "refresh2": rotated["refreshToken"].(string), "access": tokens["accessToken"].(string),
		"keySecretPart": strings.Join(strings.Split(key, "_")[3:], "_"),
	}
	for label, secret := range secrets {
		if strings.Contains(everything, secret) {
			t.Errorf("%s found in the stored data", label)
		}
	}
	if !strings.Contains(everything, "canary@example.com") {
		t.Error("Dump must include the stored email addresses")
	}
}
