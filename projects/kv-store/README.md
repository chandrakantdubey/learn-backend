# Crash-safe key-value store (append-only log)

Build a persistent key-value database on one file, the way Bitcask, many write-ahead logs and the storage layer of Kafka do: every write is appended to a log, an in-memory index maps each key to its latest record, and on startup you rebuild the index by scanning the log. You work with raw bytes, checksums and torn writes.

## Background

**Append-only.** Updating a value appends a new record; deleting appends a *tombstone*. Reads follow the index to the newest record. Appending is sequential I/O (fast) and cannot corrupt older data.

**Torn writes.** If the process or machine dies in the middle of an append, the file ends with a partial record. A checksum per record lets recovery detect this: scan from the start, stop at the first record that is short or whose checksum fails, and truncate the file there. Everything before it was fully written.

**Compaction.** Overwrites and deletes leave dead records. Compaction writes only the live records to a new file, flushes it, and atomically renames it over the old one (rename is atomic on POSIX), so a crash leaves either the old file or the new one, never a mix.

### Record format

All integers are big-endian.

```text
+---------+----------+----------+-----------+-------------+
| crc32   | keyLen   | valueLen | key bytes | value bytes |
| u32     | u32      | i32      | (UTF-8)   |             |
+---------+----------+----------+-----------+-------------+
```

- `crc32` is the CRC-32 (the same polynomial as zlib/gzip, `zlib.crc32` in Node 22) of everything after the crc field: `keyLen`, `valueLen`, key and value bytes.
- `valueLen = -1` marks a tombstone (no value bytes follow). `0` is a valid empty value.
- The data file is `<dir>/data.log`.

*Figure: every write is appended to the log with a checksum. An in-memory index maps each key to its latest record, and compaction rewrites only live records into a new file.*

```mermaid
flowchart LR
    W["set(k, v) / delete(k)"] --> LOG[("append-only log<br>records with CRC")]
    W --> IDX["in-memory index<br>key -> offset"]
    R["get(k)"] --> IDX
    IDX --> LOG
    START["startup"] --> REPLAY["replay log, stop at the<br>first bad checksum"] --> IDX
    COMPACT["compaction"] --> NEW[("new log: live records only")] --> SWAP["atomic rename"]
```

## What to build

Node.js: edit `node/starter/index.mjs` (`npm run project -- kv-store`).

`openStore(dir, { syncWrites = false })` returns a promise of a store (create `dir` if needed):

- `await set(key, value)`: `key` is a non-empty string up to 1 KiB, `value` a string or Buffer up to 16 MiB; otherwise throw `RangeError`/`TypeError`. Appends a record. With `syncWrites`, `fsync` before resolving.
- `await get(key)` returns a Buffer or `undefined`. It must read the value from the file (not keep all values in memory).
- `await delete(key)` appends a tombstone only if the key exists; returns whether it existed.
- `has(key)`, `keys()` (sorted array), `size` (number of live keys).
- `stats()` returns `{ liveKeys, fileBytes, garbageBytes }` where garbage is the bytes of records that are no longer reachable (old versions, tombstones and the records they killed).
- `await compact()` rewrites live records into a new file, fsyncs, renames over `data.log`, and continues serving reads and writes. A leftover `data.log.compact` from a crash is deleted on open.
- `await close()`. Using a closed store throws `Error('store is closed')`.
- `store.recovery` is `{ truncatedBytes }`: how many trailing bytes were cut during open (0 for a clean file).
- Concurrent calls must not interleave records: serialize writes.

On open, scan the log. Stop at the first record that has a short header or body, a checksum mismatch, a `keyLen` over 1 KiB, or a `valueLen` below `-1` or beyond the file. Truncate the file at the start of that record. (Records after a corrupt record in the middle are lost too: you cannot trust the framing after it. Real systems add per-block or per-segment checksums to limit the damage.)

## Tips

- Keep the index as `Map<key, { valueOffset, valueLen, recordLength }>` and the file size as the next append offset.
- Read with `fileHandle.read(buffer, 0, len, position)`; write with `fileHandle.write(buffer, 0, len, position)` at your tracked size so the offset is exact.
- Build each record into one Buffer and write it with a single call, so a crash cannot leave half a record written by one call and the rest by another.
- Chain writes with `this.queue = this.queue.then(...)`.

## Stretch goals

Hint files for faster startup, segment files with size-based rotation, a background compaction trigger when garbage exceeds 50%, range scans with a sorted index, an in-process LRU cache of hot values.
