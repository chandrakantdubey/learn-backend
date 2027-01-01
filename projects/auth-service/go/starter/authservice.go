// Package authservice is a SaaS auth service: one JSON HTTP service on net/http.
//
// Implement Base32Encode, Base32Decode, HOTP, TOTP, NewApp, (*App).Handler and
// (*App).Dump. The constants, Mailer, Options and apiError are provided.
package authservice

import (
	"net/http"
	"time"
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

// apiError is an error that the HTTP layer turns into
// {"error": {"code": ..., "message": ...}} with the given status and extra headers.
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

// App is the service. Add whatever state you need.
type App struct{}

// Base32Encode encodes with the RFC 4648 alphabet and no padding.
func Base32Encode(data []byte) string { panic("TODO: Base32Encode") }

// Base32Decode ignores padding, whitespace and case and fails on other characters.
func Base32Decode(text string) ([]byte, error) { panic("TODO: Base32Decode") }

// HOTP is RFC 4226 with HMAC-SHA1. digits <= 0 means 6.
func HOTP(secret []byte, counter uint64, digits int) string { panic("TODO: HOTP") }

// TOTP is RFC 6238. step is in seconds (<= 0 means 30), digits <= 0 means 6.
func TOTP(secret []byte, t time.Time, step, digits int) string { panic("TODO: TOTP") }

// NewApp builds the service.
func NewApp(o Options) *App { panic("TODO: NewApp") }

// Handler returns the service's http.Handler. It does not listen.
func (a *App) Handler() http.Handler { panic("TODO: Handler") }

// Dump returns every stored value as text, so tests can scan for secrets.
func (a *App) Dump() string { panic("TODO: Dump") }
