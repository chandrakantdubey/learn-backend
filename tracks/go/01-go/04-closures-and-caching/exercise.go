package lesson

import "time"

func Once[T any](fn func() (T, error)) func() (T, error) { panic("TODO: Once") }

func Memoize[K comparable, V any](fn func(K) V) (get func(K) V, calls func() int) {
	panic("TODO: Memoize")
}

func TTLCache[K comparable, V any](ttl time.Duration, now func() time.Time, load func(K) (V, error)) func(K) (V, error) {
	panic("TODO: TTLCache")
}

func IDGenerator(prefix string) func() string { panic("TODO: IDGenerator") }
