package lesson

import "time"

// Options holds the optional Set-Cookie attributes. Zero values mean "not set":
// a zero Expires, a nil MaxAge, and empty Domain, Path and SameSite.
type Options struct {
	Expires     time.Time
	MaxAge      *int64
	Domain      string
	Path        string
	Secure      bool
	HttpOnly    bool
	SameSite    string
	Partitioned bool
}

// Pair is one name=value entry of a Cookie request header.
type Pair struct {
	Name  string
	Value string
}

// SetCookie returns a Set-Cookie header value, or an error when the cookie is invalid.
func SetCookie(name, value string, o Options) (string, error) {
	panic("TODO: SetCookie")
}

// ParseCookieHeader parses a Cookie request header into pairs, in order.
func ParseCookieHeader(header string) []Pair {
	panic("TODO: ParseCookieHeader")
}
