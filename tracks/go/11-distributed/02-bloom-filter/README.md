# Bloom filter

A Bloom filter answers "have I seen this key?" in fixed memory. It says "definitely not" or "probably yes". It never forgets a key you added, but it can report keys you never added (false positives). Databases use it to skip disk reads for keys that are not in a file.

## Concepts

- A bit array of `m` bits and `k` hash functions. `Add` sets `k` bits. `Has` checks that all `k` are set.
- For `n` expected items and false-positive rate `p`: `m = ceil(-n * ln(p) / (ln 2)^2)` and `k = ceil((m / n) * ln 2)`.
- Cheap hashing: take two base hashes `h1`, `h2` and use `(h1 + i * h2) mod m` for `i = 0 .. k-1`. Do the arithmetic in `uint64`.
- Standard Bloom filters do not support removal.

## Your task

- `OptimalParams(n int, p float64) (bits, hashes int)`.
- `NewBloom(bits, hashes int) *Bloom` with `Add(key string)`, `Has(key string) bool` and `BitsSet() int` (bits currently 1).
- `h1` and `h2` are the first and second big-endian `uint32` values of `sha1(key)`.

## Run

```bash
npm run go -- check 11.02
```

Background: [JavaScript version](../../../node/11-distributed/02-bloom-filter/README.md), [storage engines](../../../../guides/storage-engines.md).
