package lesson

import (
	"errors"
	"time"
)

var ErrOpen = errors.New("circuit open")

type Breaker struct {
	// add fields
}

func NewBreaker(threshold int, reset time.Duration, now func() time.Time) *Breaker {
	panic("TODO: NewBreaker")
}

func (b *Breaker) Call(fn func() error) error {
	panic("TODO: Call")
}

func (b *Breaker) State() string {
	panic("TODO: State")
}
