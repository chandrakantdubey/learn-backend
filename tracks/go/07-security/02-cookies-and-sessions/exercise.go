package lesson

import "errors"

var ErrInvalidCookie = errors.New("invalid cookie")

type CookieOptions struct {
	MaxAge   *int
	Path     string
	Domain   string
	Secure   bool
	HTTPOnly bool
	SameSite string
}

func ParseCookieHeader(header string) map[string]string { panic("TODO: ParseCookieHeader") }

func SerializeSetCookie(name, value string, o CookieOptions) (string, error) {
	panic("TODO: SerializeSetCookie")
}
