package lesson

import (
	"context"
	"errors"
	"time"
)

var (
	ErrTimeout       = errors.New("pool: timed out waiting for a connection")
	ErrClosed        = errors.New("pool: closed")
	ErrNotCheckedOut = errors.New("pool: connection is not checked out")
)

type Config[T comparable] struct {
	Create         func() (T, error)
	Destroy        func(T)       // optional
	Validate       func(T) bool  // optional
	Max            int           // 0 means 10
	AcquireTimeout time.Duration // 0 means 1s
	IdleTimeout    time.Duration // 0 means 30s
	Now            func() time.Time
	// AfterFunc calls f after d and returns a function that cancels the call.
	AfterFunc func(d time.Duration, f func()) (stop func())
}

type Stats struct {
	Size    int // idle + lent + being created or destroyed
	Idle    int
	InUse   int
	Waiting int
}

func realAfterFunc(d time.Duration, f func()) func() {
	t := time.AfterFunc(d, f)
	return func() { t.Stop() }
}

type Pool[T comparable] struct {
	// add fields
}

func NewPool[T comparable](cfg Config[T]) *Pool[T] {
	panic("TODO: NewPool")
}

func (p *Pool[T]) Acquire(ctx context.Context) (T, error) {
	panic("TODO: Acquire")
}

func (p *Pool[T]) Release(conn T, err error) error {
	panic("TODO: Release")
}

func (p *Pool[T]) EvictIdle() int {
	panic("TODO: EvictIdle")
}

func (p *Pool[T]) Close() error {
	panic("TODO: Close")
}

func (p *Pool[T]) Stats() Stats {
	panic("TODO: Stats")
}
