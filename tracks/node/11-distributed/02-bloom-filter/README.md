# Bloom filter

A Bloom filter answers "have I seen this key?" in fixed memory. It can say "definitely not" or "probably yes". It never forgets a key you added, but it can report keys you never added (false positives). Databases use it to skip disk reads for keys that are not in a file.

## Concepts

- A bit array of `m` bits and `k` hash functions. `add` sets `k` bits. `has` checks that all `k` bits are set.
- For `n` expected items and false-positive rate `p`: `m = -n * ln(p) / (ln 2)^2` and `k = (m / n) * ln 2`. Round `m` and `k` up.
- Generating `k` hashes cheaply: compute two base hashes `h1`, `h2` and use `h1 + i * h2` (double hashing).
- Standard Bloom filters do not support removal. Clearing a bit could erase other keys.

## Your task

- `optimalParams(n, p)` returns `{ bits, hashes }` using the formulas above, rounded up with `Math.ceil`.
- `createBloom({ bits, hashes })` returns `{ add(key), has(key), bitsSet }`. `bitsSet` is the number of bits currently set to 1.
- Compute `h1` and `h2` as the first and second unsigned 32-bit big-endian integers of `sha1(String(key))`. Bit `i` is `(h1 + i * h2) % bits`. Use `BigInt` or `Number` arithmetic carefully: the product can exceed 2^53 only if `i` is huge, so plain numbers are fine here.

## Run

```bash
npm run check -- 11.02
```

## Going deeper

[Distributed systems](../../../../guides/distributed-systems.md), [Storage engines](../../../../guides/storage-engines.md).
