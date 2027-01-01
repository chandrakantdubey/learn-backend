package lesson

import (
	"context"
	"time"
)

type AllFailedError struct {
	Errors []error
}

func (e *AllFailedError) Error() string { return "all calls failed" }

func WithTimeout(ctx context.Context, d time.Duration, fn func(ctx context.Context) (any, error)) (any, error) {
	panic("TODO: WithTimeout")
}

func Race(ctx context.Context, fns []func(ctx context.Context) (any, error)) (any, error) {
	panic("TODO: Race")
}
