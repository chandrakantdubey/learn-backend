# Reshaping data with generics

Backend code constantly turns one shape of data into another: rows into a lookup table, events into counts, records sorted for a response. Since Go 1.18, **generics** let you write these helpers once for any element type instead of once per struct.

## Concepts

- A type parameter list `[T any, K comparable]` declares placeholders. `comparable` is required for map keys. `cmp.Ordered` covers the types with `<`.
- Map iteration order in Go is **random on purpose**. When order matters (API output, tests), sort the keys or keep a separate slice of keys in first-seen order.
- `slices.SortStableFunc` keeps equal elements in their original order, which lets you sort by several keys.
- Return new slices and maps. Callers do not expect their input to change, and a slice returned from a helper must not share a backing array with the input when it will be modified.

## Your task

- `GroupBy[T any, K comparable](items []T, key func(T) K) (map[K][]T, []K)` returns the groups and the keys in first-seen order.
- `IndexBy[T any, K comparable](items []T, key func(T) K) map[K]T`: on duplicate keys the **last** item wins.
- `CountBy[T any, K comparable](items []T, key func(T) K) map[K]int`.
- `Filter[T any](items []T, keep func(T) bool) []T` and `Map[T, U any](items []T, f func(T) U) []U` return new slices (never `nil`: an empty input gives an empty slice).
- `SortedKeys[K cmp.Ordered, V any](m map[K]V) []K` returns the keys in ascending order.
- `SortBy[T any](items []T, less ...func(a, b T) int) []T` returns a sorted **copy**. Compare with the first function; on a tie use the next one. Each function returns negative, zero or positive like `cmp.Compare`. The sort is stable.

## Run

```bash
npm run go -- check 01.01
```

Background: [Node.js version](../../../node/01-javascript/01-reshaping-data/README.md), [Go generics tutorial](https://go.dev/doc/tutorial/generics), [`slices`](https://pkg.go.dev/slices).
