package lesson

import "context"

func Generate[T any](ctx context.Context, items []T) <-chan T { panic("TODO: Generate") }

func ParallelMap[T, U any](ctx context.Context, in <-chan T, workers int, f func(T) U) <-chan U {
	panic("TODO: ParallelMap")
}

func Collect[T any](ctx context.Context, in <-chan T) []T { panic("TODO: Collect") }
