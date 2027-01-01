package lesson

import "errors"

var ErrNextTwice = errors.New("next() called multiple times")

type Ctx = map[string]any
type Next func() error
type Middleware func(ctx Ctx, next Next) error

func Compose(middlewares []Middleware, final func(ctx Ctx) error) func(ctx Ctx) error {
	panic("TODO: Compose")
}
