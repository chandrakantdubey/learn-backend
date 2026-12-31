package lesson

import "errors"

var ErrUnsafePath = errors.New("unsafe path")

type UnsafeURLError struct {
	Reason string
}

func (e *UnsafeURLError) Error() string { return "unsafe url: " + e.Reason }

func SafeJoin(base, userPath string) (string, error) { panic("TODO: SafeJoin") }

func CheckURL(rawURL string, allowedHosts []string) error { panic("TODO: CheckURL") }
