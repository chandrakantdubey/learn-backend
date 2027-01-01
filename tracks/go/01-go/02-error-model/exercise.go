package lesson

import "errors"

var ErrNotFound = errors.New("not found")

type FieldError struct {
	Path    string `json:"path"`
	Message string `json:"message"`
}

type AppError struct {
	Code    string
	Status  int
	Message string
	Fields  []FieldError
	Err     error
}

func (e *AppError) Error() string { panic("TODO: Error") }

func (e *AppError) Unwrap() error { panic("TODO: Unwrap") }

func NotFound(resource string, id any) error { panic("TODO: NotFound") }

func Validation(fields ...FieldError) error { panic("TODO: Validation") }

func Conflict(message string) error { panic("TODO: Conflict") }

func ToErrorResponse(err error) (int, map[string]any) { panic("TODO: ToErrorResponse") }
