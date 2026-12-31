package lesson

import "errors"

var ErrKeyConflict = errors.New("idempotency key reused with a different request")

type Executor struct {
	// add fields
}

func NewExecutor() *Executor {
	panic("TODO: NewExecutor")
}

func (e *Executor) Execute(key, fingerprint string, fn func() (any, error)) (any, error) {
	panic("TODO: Execute")
}
