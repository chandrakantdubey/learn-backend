package lesson

import "cmp"

func GroupBy[T any, K comparable](items []T, key func(T) K) (map[K][]T, []K) {
	panic("TODO: GroupBy")
}

func IndexBy[T any, K comparable](items []T, key func(T) K) map[K]T {
	panic("TODO: IndexBy")
}

func CountBy[T any, K comparable](items []T, key func(T) K) map[K]int {
	panic("TODO: CountBy")
}

func Filter[T any](items []T, keep func(T) bool) []T {
	panic("TODO: Filter")
}

func Map[T, U any](items []T, f func(T) U) []U {
	panic("TODO: Map")
}

func SortedKeys[K cmp.Ordered, V any](m map[K]V) []K {
	panic("TODO: SortedKeys")
}

func SortBy[T any](items []T, less ...func(a, b T) int) []T {
	panic("TODO: SortBy")
}
