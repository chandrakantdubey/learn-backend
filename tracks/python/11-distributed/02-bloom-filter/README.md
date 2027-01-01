# Bloom filter

A Bloom filter answers "have I seen this key?" in fixed memory. It says "definitely not" or "probably yes". It never forgets a key you added, but it can report keys you never added (false positives). Databases use it to skip disk reads for keys that are not in a file.

## Concepts

- A bit array of `m` bits and `k` hash functions. `add` sets `k` bits. `has` checks that all `k` are set.
- For `n` expected items and false-positive rate `p`: `m = ceil(-n * ln(p) / (ln 2)^2)` and `k = ceil((m / n) * ln 2)`.
- Cheap hashing: take two base hashes `h1`, `h2` and use `(h1 + i * h2) mod m` for `i = 0 .. k-1`.
- Standard Bloom filters do not support removal.

## Your task

- `optimal_params(n, p)` returns `(bits, hashes)`.
- `Bloom(bits, hashes)` with `add(key)`, `has(key)` and `bits_set` (the number of bits currently 1).
- `h1` and `h2` are the first and second unsigned big-endian 32-bit integers of `sha1(str(key))`.

## Run

```bash
npm run py -- check 11.02
```

Background: [JavaScript version](../../../node/11-distributed/02-bloom-filter/README.md), [storage engines](../../../../guides/storage-engines.md).
