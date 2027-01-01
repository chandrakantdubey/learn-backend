// Package authservice is a SaaS auth service: one JSON HTTP service on net/http
// with an in-memory store.
package authservice

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha1"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"net/http"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

const (
	AccessTTLSeconds = 900
	RefreshTTLMs     = int64(30 * 24 * 3600 * 1000)
	VerifyTTLMs      = int64(24 * 3600 * 1000)
	ResetTTLMs       = int64(3600 * 1000)
	LockAfter        = 5
	LockMs           = int64(15 * 60 * 1000)
	MaxBody          = 100 * 1024
)

// Mailer delivers email. Errors are ignored by the service.
type Mailer interface {
	Send(to, subject, text string) error
}

// Options configures NewApp. Zero values select the defaults.
type Options struct {
	Mailer       Mailer
	Now          func() time.Time // default time.Now
	Secret       string           // HMAC key for access tokens
	PasswordCost int              // PBKDF2-HMAC-SHA256 iterations, default 600000
	BaseURL      string           // default https://app.example.com
	AppName      string           // default Acme
}

// ------------------------------------------------------------------ TOTP primitives

const b32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"

// Base32Encode encodes with the RFC 4648 alphabet and no padding.
func Base32Encode(data []byte) string {
	var out []byte
	var bits uint
	var value uint32
	for _, b := range data {
		value = value<<8 | uint32(b)
		bits += 8
		for bits >= 5 {
			out = append(out, b32[(value>>(bits-5))&31])
			bits -= 5
		}
	}
	if bits > 0 {
		out = append(out, b32[(value<<(5-bits))&31])
	}
	return string(out)
}

// Base32Decode ignores padding, whitespace and case and fails on other characters.
func Base32Decode(text string) ([]byte, error) {
	var out []byte
	var bits uint
	var value uint32
	for _, ch := range strings.ToUpper(text) {
		if ch == '=' || ch == ' ' || ch == '\t' || ch == '\n' || ch == '\r' || ch == '\f' || ch == '\v' {
			continue
		}
		idx := strings.IndexRune(b32, ch)
		if idx < 0 {
			return nil, fmt.Errorf("invalid base32 character %q", ch)
		}
		value = value<<5 | uint32(idx)
		bits += 5
		if bits >= 8 {
			out = append(out, byte(value>>(bits-8)))
			bits -= 8
		}
	}
	return out, nil
}

// HOTP is RFC 4226 with HMAC-SHA1. digits <= 0 means 6.
func HOTP(secret []byte, counter uint64, digits int) string {
	if digits <= 0 {
		digits = 6
	}
	msg := make([]byte, 8)
	binary.BigEndian.PutUint64(msg, counter)
	mac := hmac.New(sha1.New, secret)
	mac.Write(msg)
	sum := mac.Sum(nil)
	offset := sum[len(sum)-1] & 0x0f
	code := uint64(binary.BigEndian.Uint32(sum[offset:offset+4]) & 0x7fffffff)
	mod := uint64(1)
	for i := 0; i < digits; i++ {
		mod *= 10
	}
	return fmt.Sprintf("%0*d", digits, code%mod)
}

// TOTP is RFC 6238. step is in seconds (<= 0 means 30), digits <= 0 means 6.
func TOTP(secret []byte, t time.Time, step, digits int) string {
	if step <= 0 {
		step = 30
	}
	return HOTP(secret, uint64(math.Floor(float64(t.UnixMilli())/1000/float64(step))), digits)
}

// ------------------------------------------------------------------ passwords

// pbkdf2 is PBKDF2 (RFC 8018) with HMAC-SHA256. The Go standard library has no
// scrypt, and crypto/pbkdf2 only exists from Go 1.24.
func pbkdf2(password, salt []byte, iterations, keyLen int) []byte {
	prf := hmac.New(sha256.New, password)
	hLen := prf.Size()
	blocks := (keyLen + hLen - 1) / hLen
	dk := make([]byte, 0, blocks*hLen)
	for block := 1; block <= blocks; block++ {
		prf.Reset()
		prf.Write(salt)
		prf.Write([]byte{byte(block >> 24), byte(block >> 16), byte(block >> 8), byte(block)})
		u := prf.Sum(nil)
		t := append([]byte(nil), u...)
		for i := 1; i < iterations; i++ {
			prf.Reset()
			prf.Write(u)
			u = prf.Sum(u[:0])
			for j := range t {
				t[j] ^= u[j]
			}
		}
		dk = append(dk, t...)
	}
	return dk[:keyLen]
}

func randomBytes(n int) []byte {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
	return b
}

func randomToken() string { return base64.RawURLEncoding.EncodeToString(randomBytes(32)) }

func newID() string {
	b := randomBytes(16)
	b[6] = b[6]&0x0f | 0x40
	b[8] = b[8]&0x3f | 0x80
	h := hex.EncodeToString(b)
	return h[0:8] + "-" + h[8:12] + "-" + h[12:16] + "-" + h[16:20] + "-" + h[20:]
}

func sha256Hex(s string) string {
	sum := sha256.Sum256([]byte(s))
	return hex.EncodeToString(sum[:])
}

func (a *App) hashPassword(password string) string {
	salt := randomBytes(16)
	hash := pbkdf2([]byte(password), salt, a.cost, 32)
	return fmt.Sprintf("pbkdf2-sha256$%d$%s$%s", a.cost, base64.StdEncoding.EncodeToString(salt), base64.StdEncoding.EncodeToString(hash))
}

func verifyPassword(password, stored string) bool {
	parts := strings.Split(stored, "$")
	if len(parts) != 4 {
		return false
	}
	iterations, err := strconv.Atoi(parts[1])
	if err != nil {
		return false
	}
	salt, err1 := base64.StdEncoding.DecodeString(parts[2])
	expected, err2 := base64.StdEncoding.DecodeString(parts[3])
	if err1 != nil || err2 != nil {
		return false
	}
	return subtle.ConstantTimeCompare(pbkdf2([]byte(password), salt, iterations, len(expected)), expected) == 1
}

// ------------------------------------------------------------------ store

type user struct {
	ID             string `json:"id"`
	Email          string `json:"email"`
	PasswordHash   string `json:"password_hash"`
	EmailVerified  bool   `json:"email_verified"`
	FailedAttempts int    `json:"failed_attempts"`
	LockedUntil    int64  `json:"locked_until"`
	TOTPSecret     string `json:"totp_secret"`
	TOTPEnabled    bool   `json:"totp_enabled"`
	TOTPLastStep   int64  `json:"totp_last_step"`
	CreatedAt      int64  `json:"created_at"`
}

type token struct {
	Hash      string `json:"hash"`
	UserID    string `json:"user_id"`
	Kind      string `json:"kind"`
	ExpiresAt int64  `json:"expires_at"`
	UsedAt    *int64 `json:"used_at"`
}

type session struct {
	ID        string `json:"id"`
	UserID    string `json:"user_id"`
	CreatedAt int64  `json:"created_at"`
	RevokedAt *int64 `json:"revoked_at"`
}

type refreshToken struct {
	Hash      string `json:"hash"`
	SessionID string `json:"session_id"`
	ExpiresAt int64  `json:"expires_at"`
	UsedAt    *int64 `json:"used_at"`
}

type org struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	CreatedAt int64  `json:"created_at"`
}

type membership struct {
	OrgID  string `json:"org_id"`
	UserID string `json:"user_id"`
	Role   string `json:"role"`
}

type apiKey struct {
	ID         string `json:"id"`
	UserID     string `json:"user_id"`
	Name       string `json:"name"`
	Prefix     string `json:"prefix"`
	Hash       string `json:"hash"`
	CreatedAt  int64  `json:"created_at"`
	LastUsedAt *int64 `json:"last_used_at"`
	RevokedAt  *int64 `json:"revoked_at"`
}

type store struct {
	Users         []*user         `json:"users"`
	Tokens        []*token        `json:"tokens"`
	Sessions      []*session      `json:"sessions"`
	RefreshTokens []*refreshToken `json:"refresh_tokens"`
	Orgs          []*org          `json:"orgs"`
	Memberships   []*membership   `json:"memberships"`
	APIKeys       []*apiKey       `json:"api_keys"`

	usersByID    map[string]*user
	usersByEmail map[string]*user
	tokens       map[string]*token
	sessions     map[string]*session
	refresh      map[string]*refreshToken
	keysByHash   map[string]*apiKey
}

// ------------------------------------------------------------------ app

// App is the service. Handler returns its http.Handler; it does not listen.
type App struct {
	mailer  Mailer
	now     func() time.Time
	secret  []byte
	cost    int
	baseURL string
	appName string

	mu        sync.Mutex
	db        store
	dummyHash string
	routes    []route
}

type apiError struct {
	status  int
	code    string
	message string
	headers map[string]string
}

func (e *apiError) Error() string { return e.code + ": " + e.message }

func errf(status int, code, message string) *apiError {
	return &apiError{status: status, code: code, message: message}
}

type request struct {
	r      *http.Request
	body   any
	params map[string]string
}

type route struct {
	method  string
	pattern *regexp.Regexp
	handler func(*request) (int, any, error)
}

var paramRe = regexp.MustCompile(`:(\w+)`)

func NewApp(o Options) *App {
	a := &App{mailer: o.Mailer, now: o.Now, secret: []byte(o.Secret), cost: o.PasswordCost, baseURL: o.BaseURL, appName: o.AppName}
	if a.now == nil {
		a.now = time.Now
	}
	if a.cost <= 0 {
		a.cost = 600000
	}
	if a.baseURL == "" {
		a.baseURL = "https://app.example.com"
	}
	if a.appName == "" {
		a.appName = "Acme"
	}
	a.db = store{
		usersByID: map[string]*user{}, usersByEmail: map[string]*user{}, tokens: map[string]*token{},
		sessions: map[string]*session{}, refresh: map[string]*refreshToken{}, keysByHash: map[string]*apiKey{},
	}
	a.dummyHash = a.hashPassword(randomToken())
	a.register()
	return a
}

// Dump returns every stored value as JSON text, so tests can scan for secrets.
func (a *App) Dump() string {
	a.mu.Lock()
	defer a.mu.Unlock()
	out, _ := json.Marshal(&a.db)
	return string(out)
}

func (a *App) nowMs() int64 { return a.now().UnixMilli() }

// ---- jwt

func b64(v []byte) string { return base64.RawURLEncoding.EncodeToString(v) }

func (a *App) sign(signingInput string) string {
	mac := hmac.New(sha256.New, a.secret)
	mac.Write([]byte(signingInput))
	return b64(mac.Sum(nil))
}

func (a *App) signAccess(userID, sid string) string {
	iat := a.nowMs() / 1000
	claims, _ := json.Marshal(struct {
		Sub string `json:"sub"`
		Sid string `json:"sid"`
		Typ string `json:"typ"`
		Iat int64  `json:"iat"`
		Exp int64  `json:"exp"`
	}{userID, sid, "access", iat, iat + AccessTTLSeconds})
	head := b64([]byte(`{"alg":"HS256","typ":"JWT"}`))
	body := b64(claims)
	return head + "." + body + "." + a.sign(head+"."+body)
}

func (a *App) verifyAccess(tok string) map[string]any {
	parts := strings.Split(tok, ".")
	if len(parts) != 3 {
		return nil
	}
	rawHeader, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return nil
	}
	var header map[string]any
	if json.Unmarshal(rawHeader, &header) != nil || header["alg"] != "HS256" {
		return nil
	}
	if subtle.ConstantTimeCompare([]byte(a.sign(parts[0]+"."+parts[1])), []byte(parts[2])) != 1 {
		return nil
	}
	rawClaims, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return nil
	}
	var claims map[string]any
	if json.Unmarshal(rawClaims, &claims) != nil {
		return nil
	}
	exp, ok := claims["exp"].(float64)
	if claims["typ"] != "access" || !ok || float64(a.nowMs()) >= exp*1000 {
		return nil
	}
	return claims
}

// ---- helpers (callers hold a.mu where they touch a.db)

func (a *App) issuePair(userID, sid string) map[string]any {
	refresh := "rt_" + randomToken()
	rt := &refreshToken{Hash: sha256Hex(refresh), SessionID: sid, ExpiresAt: a.nowMs() + RefreshTTLMs}
	a.db.RefreshTokens = append(a.db.RefreshTokens, rt)
	a.db.refresh[rt.Hash] = rt
	return map[string]any{"accessToken": a.signAccess(userID, sid), "refreshToken": refresh, "tokenType": "Bearer", "expiresIn": AccessTTLSeconds}
}

func (a *App) createSession(userID string) map[string]any {
	s := &session{ID: newID(), UserID: userID, CreatedAt: a.nowMs()}
	a.db.Sessions = append(a.db.Sessions, s)
	a.db.sessions[s.ID] = s
	return a.issuePair(userID, s.ID)
}

func (a *App) issueToken(userID, kind string, ttl int64) string {
	raw := randomToken()
	now := a.nowMs()
	for _, t := range a.db.Tokens {
		if t.UserID == userID && t.Kind == kind && t.UsedAt == nil {
			t.UsedAt = &now
		}
	}
	t := &token{Hash: sha256Hex(raw), UserID: userID, Kind: kind, ExpiresAt: now + ttl}
	a.db.Tokens = append(a.db.Tokens, t)
	a.db.tokens[t.Hash] = t
	return raw
}

func (a *App) findToken(raw any, kind string) *token {
	s, ok := raw.(string)
	if !ok {
		return nil
	}
	t := a.db.tokens[sha256Hex(s)]
	if t == nil || t.Kind != kind || t.UsedAt != nil || t.ExpiresAt <= a.nowMs() {
		return nil
	}
	return t
}

func (a *App) sendMail(to, subject, text string) {
	if a.mailer != nil {
		_ = a.mailer.Send(to, subject, text) // delivery problems must not break the request
	}
}

// verifyTOTP returns the accepted step.
func (a *App) verifyTOTP(secretText string, lastStep int64, code any) (int64, bool) {
	s, ok := code.(string)
	if !ok || len(s) != 6 || secretText == "" {
		return 0, false
	}
	for _, c := range s {
		if c < '0' || c > '9' {
			return 0, false
		}
	}
	secret, err := Base32Decode(secretText)
	if err != nil {
		return 0, false
	}
	current := a.nowMs() / 1000 / 30
	for _, delta := range []int64{0, -1, 1} {
		step := current + delta
		if step <= lastStep {
			continue
		}
		if subtle.ConstantTimeCompare([]byte(HOTP(secret, uint64(step), 6)), []byte(s)) == 1 {
			return step, true
		}
	}
	return 0, false
}

func (a *App) roleOf(orgID, userID string) string {
	for _, m := range a.db.Memberships {
		if m.OrgID == orgID && m.UserID == userID {
			return m.Role
		}
	}
	return ""
}

func (a *App) orgsOf(userID string) []map[string]any {
	type row struct {
		o    *org
		role string
	}
	var rows []row
	for _, m := range a.db.Memberships {
		if m.UserID == userID {
			for _, o := range a.db.Orgs {
				if o.ID == m.OrgID {
					rows = append(rows, row{o, m.Role})
				}
			}
		}
	}
	sort.SliceStable(rows, func(i, j int) bool {
		if rows[i].o.CreatedAt != rows[j].o.CreatedAt {
			return rows[i].o.CreatedAt < rows[j].o.CreatedAt
		}
		return rows[i].o.ID < rows[j].o.ID
	})
	out := make([]map[string]any, 0, len(rows))
	for _, r := range rows {
		out = append(out, map[string]any{"id": r.o.ID, "name": r.o.Name, "role": r.role})
	}
	return out
}

// ---- validation

func field(body any, key string) (any, bool) {
	if m, ok := body.(map[string]any); ok {
		v, present := m[key]
		return v, present
	}
	return nil, false
}

func stringField(body any, key string) (string, bool) {
	v, _ := field(body, key)
	s, ok := v.(string)
	return s, ok
}

func normalizeEmail(v any) string {
	if s, ok := v.(string); ok {
		return strings.ToLower(strings.TrimSpace(s))
	}
	return ""
}

var emailRe = regexp.MustCompile(`^[^\s@]+@[^\s@]+\.[^\s@]+$`)

func validEmail(e string) bool { return len(e) <= 254 && emailRe.MatchString(e) }

func checkPassword(v any) (string, error) {
	p, ok := v.(string)
	if n := utf8.RuneCountInString(p); !ok || n < 10 || n > 128 {
		return "", errf(400, "validation_failed", "password must be 10-128 characters")
	}
	return p, nil
}

func checkName(v any) (string, error) {
	name, ok := v.(string)
	if n := utf8.RuneCountInString(name); !ok || n == 0 || n > 100 {
		return "", errf(400, "validation_failed", "name must be 1-100 characters")
	}
	return name, nil
}

// encodeURIComponent mirrors the JavaScript function.
func encodeURIComponent(s string) string {
	const safe = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_.!~*'()"
	var sb strings.Builder
	for i := 0; i < len(s); i++ {
		if strings.IndexByte(safe, s[i]) >= 0 {
			sb.WriteByte(s[i])
		} else {
			fmt.Fprintf(&sb, "%%%02X", s[i])
		}
	}
	return sb.String()
}

var bearerRe = regexp.MustCompile(`^Bearer (\S+)$`)

// authenticate returns the user id and, for access tokens, the session id.
func (a *App) authenticate(r *request, accessOnly bool) (string, string, error) {
	m := bearerRe.FindStringSubmatch(strings.TrimSpace(r.r.Header.Get("Authorization")))
	if m == nil {
		return "", "", errf(401, "unauthenticated", "Missing or malformed credentials")
	}
	credential := m[1]
	a.mu.Lock()
	defer a.mu.Unlock()
	if strings.HasPrefix(credential, "sk_") {
		if accessOnly {
			return "", "", errf(401, "unauthenticated", "This endpoint requires an access token")
		}
		key := a.db.keysByHash[sha256Hex(credential)]
		if key == nil || key.RevokedAt != nil {
			return "", "", errf(401, "unauthenticated", "Invalid API key")
		}
		now := a.nowMs()
		key.LastUsedAt = &now
		return key.UserID, "", nil
	}
	claims := a.verifyAccess(credential)
	sub, _ := claims["sub"].(string)
	sid, _ := claims["sid"].(string)
	if claims == nil || sub == "" || sid == "" {
		return "", "", errf(401, "unauthenticated", "Invalid or expired token")
	}
	if s := a.db.sessions[sid]; s == nil || s.RevokedAt != nil {
		return "", "", errf(401, "unauthenticated", "Session has ended")
	}
	return sub, sid, nil
}

// ---- routes

func (a *App) add(method, pattern string, h func(*request) (int, any, error)) {
	expr := "^" + paramRe.ReplaceAllString(pattern, `(?P<$1>[^/]+)`) + "$"
	a.routes = append(a.routes, route{method, regexp.MustCompile(expr), h})
}

func (a *App) register() {
	a.add("POST", "/signup", a.signup)
	a.add("POST", "/verify-email", a.verifyEmail)
	a.add("POST", "/verify-email/resend", a.resend)
	a.add("POST", "/login", a.login)
	a.add("POST", "/token/refresh", a.refresh)
	a.add("POST", "/logout", a.logout)
	a.add("POST", "/password/forgot", a.forgot)
	a.add("POST", "/password/reset", a.reset)
	a.add("GET", "/me", a.me)
	a.add("POST", "/2fa/setup", a.setup2FA)
	a.add("POST", "/2fa/enable", a.enable2FA)
	a.add("POST", "/2fa/disable", a.disable2FA)
	a.add("POST", "/api-keys", a.createKey)
	a.add("GET", "/api-keys", a.listKeys)
	a.add("DELETE", "/api-keys/:id", a.deleteKey)
	a.add("GET", "/orgs", a.listOrgs)
	a.add("POST", "/orgs", a.createOrg)
	a.add("GET", "/orgs/:id/members", a.listMembers)
	a.add("POST", "/orgs/:id/members", a.addMember)
	a.add("PATCH", "/orgs/:id/members/:userId", a.changeRole)
	a.add("DELETE", "/orgs/:id/members/:userId", a.removeMember)
}

func (a *App) signup(r *request) (int, any, error) {
	email := normalizeEmail(bodyValue(r.body, "email"))
	if !validEmail(email) {
		return 0, nil, errf(400, "validation_failed", "a valid email is required")
	}
	password, err := checkPassword(bodyValue(r.body, "password"))
	if err != nil {
		return 0, nil, err
	}
	orgName := strings.SplitN(email, "@", 2)[0] + "'s workspace"
	if v, present := field(r.body, "orgName"); present {
		s, ok := v.(string)
		if n := utf8.RuneCountInString(s); !ok || n == 0 || n > 100 {
			return 0, nil, errf(400, "validation_failed", "orgName must be 1-100 characters")
		}
		orgName = s
	}
	a.mu.Lock()
	taken := a.db.usersByEmail[email] != nil
	a.mu.Unlock()
	if taken {
		return 0, nil, errf(409, "email_taken", "That email is already registered")
	}
	passwordHash := a.hashPassword(password)
	a.mu.Lock()
	if a.db.usersByEmail[email] != nil {
		a.mu.Unlock()
		return 0, nil, errf(409, "email_taken", "That email is already registered")
	}
	now := a.nowMs()
	u := &user{ID: newID(), Email: email, PasswordHash: passwordHash, CreatedAt: now}
	o := &org{ID: newID(), Name: orgName, CreatedAt: now}
	a.db.Users = append(a.db.Users, u)
	a.db.usersByID[u.ID] = u
	a.db.usersByEmail[email] = u
	a.db.Orgs = append(a.db.Orgs, o)
	a.db.Memberships = append(a.db.Memberships, &membership{OrgID: o.ID, UserID: u.ID, Role: "owner"})
	tok := a.issueToken(u.ID, "verify", VerifyTTLMs)
	a.mu.Unlock()
	a.sendMail(email, "Verify your email", fmt.Sprintf("Welcome to %s. Confirm your address: %s/verify-email?token=%s", a.appName, a.baseURL, tok))
	return 201, map[string]any{"userId": u.ID, "orgId": o.ID}, nil
}

func bodyValue(body any, key string) any {
	v, _ := field(body, key)
	return v
}

func (a *App) verifyEmail(r *request) (int, any, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	t := a.findToken(bodyValue(r.body, "token"), "verify")
	if t == nil {
		return 0, nil, errf(400, "invalid_token", "The token is invalid or expired")
	}
	now := a.nowMs()
	t.UsedAt = &now
	a.db.usersByID[t.UserID].EmailVerified = true
	return 200, map[string]any{"verified": true}, nil
}

func (a *App) resend(r *request) (int, any, error) {
	var mailTo, tok string
	a.mu.Lock()
	if u := a.db.usersByEmail[normalizeEmail(bodyValue(r.body, "email"))]; u != nil && !u.EmailVerified {
		mailTo, tok = u.Email, a.issueToken(u.ID, "verify", VerifyTTLMs)
	}
	a.mu.Unlock()
	if tok != "" {
		a.sendMail(mailTo, "Verify your email", fmt.Sprintf("Confirm your address: %s/verify-email?token=%s", a.baseURL, tok))
	}
	return 202, map[string]any{"status": "ok"}, nil
}

func (a *App) login(r *request) (int, any, error) {
	email := normalizeEmail(bodyValue(r.body, "email"))
	password, passwordIsString := bodyValue(r.body, "password").(string)

	var u *user
	hash := a.dummyHash
	a.mu.Lock()
	if passwordIsString && email != "" {
		u = a.db.usersByEmail[email]
	}
	if u != nil {
		if u.LockedUntil > a.nowMs() {
			retry := int64(math.Ceil(float64(u.LockedUntil-a.nowMs()) / 1000))
			a.mu.Unlock()
			return 0, nil, &apiError{status: 429, code: "account_locked", message: "Too many failed attempts. Try again later.", headers: map[string]string{"Retry-After": strconv.FormatInt(retry, 10)}}
		}
		hash = u.PasswordHash
	}
	a.mu.Unlock()

	passwordOK := passwordIsString && verifyPassword(password, hash)

	a.mu.Lock()
	defer a.mu.Unlock()
	recordFailure := func() {
		if u == nil {
			return
		}
		u.FailedAttempts++
		if u.FailedAttempts >= LockAfter {
			u.FailedAttempts = 0
			u.LockedUntil = a.nowMs() + LockMs
		}
	}
	if u == nil || !passwordOK {
		recordFailure()
		return 0, nil, errf(401, "invalid_credentials", "Invalid email or password")
	}
	if !u.EmailVerified {
		return 0, nil, errf(403, "email_not_verified", "Verify your email before logging in")
	}
	if u.TOTPEnabled {
		code, present := field(r.body, "totp")
		if !present {
			return 0, nil, errf(401, "totp_required", "A one-time code is required")
		}
		step, ok := a.verifyTOTP(u.TOTPSecret, u.TOTPLastStep, code)
		if !ok {
			recordFailure()
			return 0, nil, errf(401, "invalid_totp", "Invalid one-time code")
		}
		u.TOTPLastStep = step
	}
	u.FailedAttempts = 0
	return 200, a.createSession(u.ID), nil
}

func (a *App) refresh(r *request) (int, any, error) {
	raw, _ := bodyValue(r.body, "refreshToken").(string)
	a.mu.Lock()
	defer a.mu.Unlock()
	rt := a.db.refresh[sha256Hex(raw)]
	if rt == nil {
		return 0, nil, errf(401, "invalid_refresh_token", "Unknown refresh token")
	}
	s := a.db.sessions[rt.SessionID]
	if s.RevokedAt != nil {
		return 0, nil, errf(401, "invalid_refresh_token", "Session has ended")
	}
	now := a.nowMs()
	if rt.UsedAt != nil {
		s.RevokedAt = &now
		return 0, nil, errf(401, "refresh_reuse_detected", "Refresh token reuse detected; the session was revoked")
	}
	if rt.ExpiresAt <= now {
		return 0, nil, errf(401, "invalid_refresh_token", "Refresh token expired")
	}
	rt.UsedAt = &now
	return 200, a.issuePair(s.UserID, s.ID), nil
}

func (a *App) logout(r *request) (int, any, error) {
	_, sid, err := a.authenticate(r, true)
	if err != nil {
		return 0, nil, err
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	now := a.nowMs()
	a.db.sessions[sid].RevokedAt = &now
	return 204, nil, nil
}

func (a *App) forgot(r *request) (int, any, error) {
	var mailTo, tok string
	a.mu.Lock()
	if u := a.db.usersByEmail[normalizeEmail(bodyValue(r.body, "email"))]; u != nil {
		mailTo, tok = u.Email, a.issueToken(u.ID, "reset", ResetTTLMs)
	}
	a.mu.Unlock()
	if tok != "" {
		a.sendMail(mailTo, "Reset your password", fmt.Sprintf("Reset it here: %s/reset-password?token=%s", a.baseURL, tok))
	}
	return 202, map[string]any{"status": "ok"}, nil
}

func (a *App) reset(r *request) (int, any, error) {
	password, err := checkPassword(bodyValue(r.body, "password"))
	if err != nil {
		return 0, nil, err
	}
	rawToken := bodyValue(r.body, "token")
	a.mu.Lock()
	ok := a.findToken(rawToken, "reset") != nil
	a.mu.Unlock()
	if !ok {
		return 0, nil, errf(400, "invalid_token", "The token is invalid or expired")
	}
	passwordHash := a.hashPassword(password)
	a.mu.Lock()
	defer a.mu.Unlock()
	t := a.findToken(rawToken, "reset") // the token may have been spent while hashing
	if t == nil {
		return 0, nil, errf(400, "invalid_token", "The token is invalid or expired")
	}
	now := a.nowMs()
	t.UsedAt = &now
	u := a.db.usersByID[t.UserID]
	u.PasswordHash, u.FailedAttempts, u.LockedUntil, u.EmailVerified = passwordHash, 0, 0, true
	for _, s := range a.db.Sessions {
		if s.UserID == u.ID && s.RevokedAt == nil {
			s.RevokedAt = &now
		}
	}
	return 200, map[string]any{"reset": true}, nil
}

func (a *App) me(r *request) (int, any, error) {
	userID, _, err := a.authenticate(r, false)
	if err != nil {
		return 0, nil, err
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	u := a.db.usersByID[userID]
	return 200, map[string]any{"id": u.ID, "email": u.Email, "emailVerified": u.EmailVerified, "totpEnabled": u.TOTPEnabled, "orgs": a.orgsOf(userID)}, nil
}

func (a *App) setup2FA(r *request) (int, any, error) {
	userID, _, err := a.authenticate(r, true)
	if err != nil {
		return 0, nil, err
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	u := a.db.usersByID[userID]
	if u.TOTPEnabled {
		return 0, nil, errf(409, "already_enabled", "Two-factor authentication is already enabled")
	}
	secret := Base32Encode(randomBytes(20))
	u.TOTPSecret, u.TOTPLastStep = secret, 0
	label := encodeURIComponent(a.appName) + ":" + encodeURIComponent(u.Email)
	return 200, map[string]any{"secret": secret, "otpauthUrl": fmt.Sprintf("otpauth://totp/%s?secret=%s&issuer=%s", label, secret, encodeURIComponent(a.appName))}, nil
}

func (a *App) enable2FA(r *request) (int, any, error) {
	userID, _, err := a.authenticate(r, true)
	if err != nil {
		return 0, nil, err
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	u := a.db.usersByID[userID]
	step, ok := int64(0), false
	if !u.TOTPEnabled {
		step, ok = a.verifyTOTP(u.TOTPSecret, u.TOTPLastStep, bodyValue(r.body, "code"))
	}
	if !ok {
		return 0, nil, errf(400, "invalid_totp", "Invalid one-time code")
	}
	u.TOTPEnabled, u.TOTPLastStep = true, step
	return 200, map[string]any{"enabled": true}, nil
}

func (a *App) disable2FA(r *request) (int, any, error) {
	userID, _, err := a.authenticate(r, true)
	if err != nil {
		return 0, nil, err
	}
	a.mu.Lock()
	hash := a.db.usersByID[userID].PasswordHash
	a.mu.Unlock()
	password, isString := bodyValue(r.body, "password").(string)
	if !isString || !verifyPassword(password, hash) {
		return 0, nil, errf(401, "invalid_credentials", "Invalid password")
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	u := a.db.usersByID[userID]
	ok := false
	if u.TOTPEnabled {
		_, ok = a.verifyTOTP(u.TOTPSecret, u.TOTPLastStep, bodyValue(r.body, "code"))
	}
	if !ok {
		return 0, nil, errf(400, "invalid_totp", "Invalid one-time code")
	}
	u.TOTPEnabled, u.TOTPSecret, u.TOTPLastStep = false, "", 0
	return 200, map[string]any{"enabled": false}, nil
}

func (a *App) createKey(r *request) (int, any, error) {
	userID, _, err := a.authenticate(r, true)
	if err != nil {
		return 0, nil, err
	}
	name, err := checkName(bodyValue(r.body, "name"))
	if err != nil {
		return 0, nil, err
	}
	prefix := hex.EncodeToString(randomBytes(4))
	key := "sk_live_" + prefix + "_" + randomToken()
	k := &apiKey{ID: newID(), UserID: userID, Name: name, Prefix: prefix, Hash: sha256Hex(key)}
	a.mu.Lock()
	defer a.mu.Unlock()
	k.CreatedAt = a.nowMs()
	a.db.APIKeys = append(a.db.APIKeys, k)
	a.db.keysByHash[k.Hash] = k
	return 201, map[string]any{"id": k.ID, "name": name, "prefix": prefix, "key": key}, nil
}

func (a *App) listKeys(r *request) (int, any, error) {
	userID, _, err := a.authenticate(r, true)
	if err != nil {
		return 0, nil, err
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	var keys []*apiKey
	for _, k := range a.db.APIKeys {
		if k.UserID == userID && k.RevokedAt == nil {
			keys = append(keys, k)
		}
	}
	sort.SliceStable(keys, func(i, j int) bool {
		if keys[i].CreatedAt != keys[j].CreatedAt {
			return keys[i].CreatedAt < keys[j].CreatedAt
		}
		return keys[i].ID < keys[j].ID
	})
	data := make([]map[string]any, 0, len(keys))
	for _, k := range keys {
		var last any
		if k.LastUsedAt != nil {
			last = *k.LastUsedAt
		}
		data = append(data, map[string]any{"id": k.ID, "name": k.Name, "prefix": k.Prefix, "createdAt": k.CreatedAt, "lastUsedAt": last})
	}
	return 200, map[string]any{"data": data}, nil
}

func (a *App) deleteKey(r *request) (int, any, error) {
	userID, _, err := a.authenticate(r, true)
	if err != nil {
		return 0, nil, err
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	for _, k := range a.db.APIKeys {
		if k.ID == r.params["id"] && k.UserID == userID && k.RevokedAt == nil {
			now := a.nowMs()
			k.RevokedAt = &now
			return 204, nil, nil
		}
	}
	return 0, nil, errf(404, "not_found", "No such API key")
}

func (a *App) listOrgs(r *request) (int, any, error) {
	userID, _, err := a.authenticate(r, false)
	if err != nil {
		return 0, nil, err
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	return 200, map[string]any{"data": a.orgsOf(userID)}, nil
}

func (a *App) createOrg(r *request) (int, any, error) {
	userID, _, err := a.authenticate(r, false)
	if err != nil {
		return 0, nil, err
	}
	name, err := checkName(bodyValue(r.body, "name"))
	if err != nil {
		return 0, nil, err
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	o := &org{ID: newID(), Name: name, CreatedAt: a.nowMs()}
	a.db.Orgs = append(a.db.Orgs, o)
	a.db.Memberships = append(a.db.Memberships, &membership{OrgID: o.ID, UserID: userID, Role: "owner"})
	return 201, map[string]any{"id": o.ID, "name": name, "role": "owner"}, nil
}

// memberOf authenticates and returns the caller's id and role in the organization.
// It leaves a.mu locked on success; the caller must unlock.
func (a *App) memberOf(r *request) (string, string, error) {
	userID, _, err := a.authenticate(r, false)
	if err != nil {
		return "", "", err
	}
	a.mu.Lock()
	role := a.roleOf(r.params["id"], userID)
	if role == "" {
		a.mu.Unlock()
		return "", "", errf(404, "not_found", "No such organization")
	}
	return userID, role, nil
}

func (a *App) listMembers(r *request) (int, any, error) {
	if _, _, err := a.memberOf(r); err != nil {
		return 0, nil, err
	}
	defer a.mu.Unlock()
	data := []map[string]any{}
	for _, m := range a.db.Memberships {
		if m.OrgID == r.params["id"] {
			data = append(data, map[string]any{"userId": m.UserID, "email": a.db.usersByID[m.UserID].Email, "role": m.Role})
		}
	}
	sort.SliceStable(data, func(i, j int) bool { return data[i]["email"].(string) < data[j]["email"].(string) })
	return 200, map[string]any{"data": data}, nil
}

func (a *App) addMember(r *request) (int, any, error) {
	_, role, err := a.memberOf(r)
	if err != nil {
		return 0, nil, err
	}
	defer a.mu.Unlock()
	if role == "member" {
		return 0, nil, errf(403, "forbidden", "Only owners and admins can add members")
	}
	wanted := "member"
	if v := bodyValue(r.body, "role"); v != nil {
		s, ok := v.(string)
		if !ok || (s != "member" && s != "admin") {
			return 0, nil, errf(400, "validation_failed", "role must be member or admin")
		}
		wanted = s
	}
	if wanted == "admin" && role != "owner" {
		return 0, nil, errf(403, "forbidden", "Only the owner can add admins")
	}
	target := a.db.usersByEmail[normalizeEmail(bodyValue(r.body, "email"))]
	if target == nil {
		return 0, nil, errf(404, "user_not_found", "No user with that email")
	}
	if a.roleOf(r.params["id"], target.ID) != "" {
		return 0, nil, errf(409, "already_member", "Already a member")
	}
	a.db.Memberships = append(a.db.Memberships, &membership{OrgID: r.params["id"], UserID: target.ID, Role: wanted})
	return 201, map[string]any{"userId": target.ID, "role": wanted}, nil
}

func (a *App) changeRole(r *request) (int, any, error) {
	_, role, err := a.memberOf(r)
	if err != nil {
		return 0, nil, err
	}
	defer a.mu.Unlock()
	if role != "owner" {
		return 0, nil, errf(403, "forbidden", "Only the owner can change roles")
	}
	targetRole := a.roleOf(r.params["id"], r.params["userId"])
	if targetRole == "" {
		return 0, nil, errf(404, "not_found", "No such member")
	}
	if targetRole == "owner" {
		return 0, nil, errf(400, "cannot_change_owner", "The owner's role cannot be changed")
	}
	wanted, _ := bodyValue(r.body, "role").(string)
	if wanted != "member" && wanted != "admin" {
		return 0, nil, errf(400, "validation_failed", "role must be member or admin")
	}
	for _, m := range a.db.Memberships {
		if m.OrgID == r.params["id"] && m.UserID == r.params["userId"] {
			m.Role = wanted
		}
	}
	return 200, map[string]any{"userId": r.params["userId"], "role": wanted}, nil
}

func (a *App) removeMember(r *request) (int, any, error) {
	userID, role, err := a.memberOf(r)
	if err != nil {
		return 0, nil, err
	}
	defer a.mu.Unlock()
	targetRole := a.roleOf(r.params["id"], r.params["userId"])
	if targetRole == "" {
		return 0, nil, errf(404, "not_found", "No such member")
	}
	if r.params["userId"] == userID {
		if role == "owner" {
			return 0, nil, errf(400, "owner_cannot_leave", "The owner cannot leave the organization")
		}
	} else {
		if role == "member" {
			return 0, nil, errf(403, "forbidden", "Only owners and admins can remove members")
		}
		if targetRole == "owner" || (targetRole == "admin" && role != "owner") {
			return 0, nil, errf(403, "forbidden", "Not allowed to remove that member")
		}
	}
	kept := a.db.Memberships[:0]
	for _, m := range a.db.Memberships {
		if !(m.OrgID == r.params["id"] && m.UserID == r.params["userId"]) {
			kept = append(kept, m)
		}
	}
	a.db.Memberships = kept
	return 204, nil, nil
}

// ------------------------------------------------------------------ http plumbing

// Handler returns the service's http.Handler.
func (a *App) Handler() http.Handler { return http.HandlerFunc(a.serve) }

func (a *App) serve(w http.ResponseWriter, r *http.Request) {
	status, body, err := a.dispatch(r)
	var extra map[string]string
	if err != nil {
		var ae *apiError
		if !errors.As(err, &ae) {
			ae = errf(500, "internal", "Internal Server Error")
		}
		status, extra = ae.status, ae.headers
		body = map[string]any{"error": map[string]any{"code": ae.code, "message": ae.message}}
	}
	var payload []byte
	if body != nil {
		payload, _ = json.Marshal(body)
	}
	h := w.Header()
	if len(payload) > 0 {
		h.Set("Content-Type", "application/json; charset=utf-8")
	}
	h.Set("Cache-Control", "no-store")
	if status != 204 {
		h.Set("Content-Length", strconv.Itoa(len(payload)))
	}
	for k, v := range extra {
		h.Set(k, v)
	}
	w.WriteHeader(status)
	if status != 204 {
		_, _ = w.Write(payload)
	}
}

func (a *App) dispatch(r *http.Request) (status int, body any, err error) {
	defer func() {
		if p := recover(); p != nil {
			status, body, err = 0, nil, errf(500, "internal", "Internal Server Error")
		}
	}()
	path := r.URL.EscapedPath()
	var candidates []route
	var matches [][]string
	for _, rt := range a.routes {
		if m := rt.pattern.FindStringSubmatch(path); m != nil {
			candidates = append(candidates, rt)
			matches = append(matches, m)
		}
	}
	if len(candidates) == 0 {
		return 0, nil, errf(404, "not_found", "No such route")
	}
	hit := -1
	methods := make([]string, len(candidates))
	for i, c := range candidates {
		methods[i] = c.method
		if c.method == r.Method && hit < 0 {
			hit = i
		}
	}
	if hit < 0 {
		e := errf(405, "method_not_allowed", "Method not allowed")
		e.headers = map[string]string{"Allow": strings.Join(methods, ", ")}
		return 0, nil, e
	}
	var parsed any
	if r.Method == "POST" || r.Method == "PUT" || r.Method == "PATCH" {
		raw, readErr := io.ReadAll(io.LimitReader(r.Body, MaxBody+1))
		if readErr != nil {
			return 0, nil, errf(400, "invalid_json", "Body must be valid JSON")
		}
		if len(raw) > MaxBody {
			return 0, nil, errf(413, "payload_too_large", "Request body too large")
		}
		if len(raw) > 0 {
			if json.Unmarshal(raw, &parsed) != nil {
				return 0, nil, errf(400, "invalid_json", "Body must be valid JSON")
			}
		}
	}
	params := map[string]string{}
	for i, name := range candidates[hit].pattern.SubexpNames() {
		if name != "" {
			params[name] = matches[hit][i]
		}
	}
	return candidates[hit].handler(&request{r: r, body: parsed, params: params})
}
