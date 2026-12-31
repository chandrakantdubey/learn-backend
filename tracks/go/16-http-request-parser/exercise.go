package lesson

import "errors"

var ErrMalformed = errors.New("malformed request")

type Request struct {
	Method, Target, Path, Version string
	Query                         map[string]string
	Headers                       map[string]string
	Body                          []byte
	Consumed                      int
}

func ParseRequest(raw []byte) (*Request, error) {
	panic("TODO: ParseRequest")
}
