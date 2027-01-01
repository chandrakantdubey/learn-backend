package lesson

import "net/http"

// CSRFConfig configures CSRFProtect.
type CSRFConfig struct {
	AllowedOrigins []string
	// Secret enables the synchronizer token check when it is not empty.
	Secret string
	// SessionID returns the session id of the request, or "" when there is none.
	SessionID func(r *http.Request) string
}

func CSRFToken(sessionID, secret string) string { panic("TODO: CSRFToken") }

func VerifyCSRFToken(sessionID, token, secret string) bool { panic("TODO: VerifyCSRFToken") }

func CheckProvenance(method string, header http.Header, allowedOrigins []string) (bool, string) {
	panic("TODO: CheckProvenance")
}

func CSRFProtect(next http.Handler, cfg CSRFConfig) http.Handler { panic("TODO: CSRFProtect") }
