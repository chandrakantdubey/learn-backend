package lesson

import "time"

func Retry(fn func() error, attempts int, base, max time.Duration,
	sleep func(time.Duration), rnd func() float64, retryable func(error) bool) error {
	panic("TODO: Retry")
}
