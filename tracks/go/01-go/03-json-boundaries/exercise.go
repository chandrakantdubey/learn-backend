package lesson

import "errors"

var (
	ErrTrailingData = errors.New("trailing data after JSON value")
	ErrNotObject    = errors.New("expected a JSON object")
	ErrNull         = errors.New("expected a value, got null")
)

func DecodeStrict(data []byte, dst any) error { panic("TODO: DecodeStrict") }

func DecodeObject(data []byte) (map[string]any, error) { panic("TODO: DecodeObject") }

func Canonical(v any) ([]byte, error) { panic("TODO: Canonical") }
