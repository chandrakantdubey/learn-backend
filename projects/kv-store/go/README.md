# Key-value store in Go

Specification: [../README.md](../README.md). Edit `starter/store.go`.

```bash
npm run project -- kv-store --lang go              # your code
npm run project -- kv-store --lang go --reference  # the reference solution
```

The package is `kvstore`. The tests run with `-race`.

## API

| Specification (JavaScript) | Go |
|---|---|
| `openStore(dir, { syncWrites })` | `Open(dir string, opts Options) (*Store, error)`; `Options{SyncWrites bool}` |
| `MAX_KEY_BYTES`, `MAX_VALUE_BYTES` | `MaxKeyBytes`, `MaxValueBytes` (provided) |
| `set(key, value)` | `(*Store).Set(key string, value []byte) error`; a nil slice is an empty value |
| `get(key)` | `Get(key string) (value []byte, ok bool, err error)`; `ok` is false for a missing key |
| `delete(key)` | `Delete(key string) (existed bool, err error)` |
| `has(key)`, `keys()`, `size` | `Has(key) bool`, `Keys() []string` (sorted), `Len() int` |
| `stats()` | `Stats() Stats{LiveKeys int; FileBytes, GarbageBytes int64}` |
| `compact()` | `Compact() error` |
| `close()` | `Close() error`; closing twice returns nil |
| `store.recovery` | `Recovery() Recovery{TruncatedBytes int64}` |
| `RangeError` | `ErrInvalidKey` (empty or over 1024 bytes), `ErrValueTooLarge` (over 16 MiB) |
| `Error('store is closed')` | `ErrClosed`, message `store is closed` |
| `TypeError` | not applicable: the types are checked by the compiler |

Test errors with `errors.Is`. The starter provides the constants, errors, `Options`, `Recovery` and `Stats`.

## Notes

- **Concurrency.** Node.js serializes writes with a promise queue. In Go, use one `sync.RWMutex`: `Set`, `Delete`, `Compact` and `Close` take the write lock; `Get`, `Has`, `Keys`, `Len` and `Stats` take the read lock. `os.File.ReadAt` is safe for concurrent readers. Validate the key and value before taking the lock, check `closed` after taking it.
- **Closed stores.** `Set`, `Get`, `Delete` and `Compact` return `ErrClosed` after `Close`. `Has`, `Keys`, `Len` and `Stats` do not check.
- **File I/O.** Open with `os.OpenFile(path, os.O_RDWR|os.O_CREATE, 0o644)`. Track the next append offset and write each record with a single `WriteAt` at that offset. With `SyncWrites`, call `File.Sync()` after it. Use `ReadAt` for values and the scan.
- **Format.** `encoding/binary` `BigEndian` for the integers, `hash/crc32.ChecksumIEEE` for the checksum (it is the zlib polynomial). To checksum header and body without concatenating them, use `crc32.Update(crc32.ChecksumIEEE(header[4:]), crc32.IEEETable, body)`.
- **Scan.** Check the lengths against `MaxKeyBytes`, `MaxValueBytes` and the file size before allocating the body. Truncate with `File.Truncate` at the first bad record.
- **Compaction.** Write `data.log.compact`, `Sync` it, close it, `os.Rename` it over `data.log`, and reopen the file. Remove the temporary file if anything fails.
- **Sorting.** `sort.Strings` sorts by UTF-8 bytes, which is Unicode code point order.
- The tests create a directory with `os.MkdirTemp` and remove it in `t.Cleanup`. Stores are closed in cleanup, and a panic in the starter's `Close` is recovered there so it does not hide the real failure.
