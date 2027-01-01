# Key-value store in Python

Specification: [../README.md](../README.md). Edit `starter/kv_store.py`.

```bash
npm run project -- kv-store --lang python              # your code
npm run project -- kv-store --lang python --reference  # the reference solution
```

## API

Standard library only (`os`, `struct`, `zlib`, `threading`). The API is synchronous and thread-safe.

| Specification (JavaScript) | Python |
|---|---|
| `openStore(dir, { syncWrites })` | `open_store(directory, *, sync_writes=False) -> Store` |
| `MAX_KEY_BYTES`, `MAX_VALUE_BYTES` | same names (provided) |
| `await set(key, value)` | `store.set(key, value)`; `value` is `str` (UTF-8) or `bytes`/`bytearray`/`memoryview` |
| `await get(key)` | `store.get(key) -> bytes or None` |
| `await delete(key)` | `store.delete(key) -> bool` |
| `has(key)`, `keys()`, `size` | `store.has(key)`, `store.keys() -> list[str]` (sorted), `store.size` (property) |
| `stats()` | `store.stats() -> Stats(live_keys, file_bytes, garbage_bytes)` |
| `await compact()` | `store.compact()` |
| `await close()` | `store.close()`; also a context manager (`with open_store(d) as store:`) |
| `store.recovery` | `store.recovery -> Recovery(truncated_bytes)` |
| `RangeError` (bad key or value size) | `ValueError` |
| `TypeError` | `TypeError` (key not `str`, value not `str`/bytes-like) |
| `Error('store is closed')` | `StoreClosedError(RuntimeError)`, message `store is closed` |

`Recovery` and `Stats` are frozen dataclasses. They are provided in the starter together with `StoreClosedError` and the constants.

## Notes

- **Concurrency.** Node.js serializes writes with a promise queue. In Python, guard every public method with one `threading.RLock` so that records from concurrent threads never interleave and a compaction never runs in the middle of an append. Validate arguments before taking the lock, and check for a closed store both before and after taking it.
- **Closed stores.** `set`, `get`, `delete` and `compact` raise `StoreClosedError` after `close()`. `close()` is idempotent. `has`, `keys` and `size` do not check, as in the JavaScript version.
- **File I/O.** Open `data.log` in `r+b` mode (create it first with `open(path, "ab").close()`). Track the next append offset yourself, `seek` to it before each write, build the whole record in one `bytes` object and write it with one `write` call, then `flush()`. With `sync_writes`, call `os.fsync(f.fileno())` after the flush. Read values with `seek` and `read` under the lock.
- **Format.** `struct.pack(">Ii", key_len, value_len)` is the part after the crc; the crc is `zlib.crc32` of those bytes plus key and value, packed with `">I"`. Python's `zlib.crc32` already returns an unsigned value.
- **Compaction.** Write `data.log.compact`, `flush` and `os.fsync` it, close the old file, `os.replace` it over `data.log` and reopen. A rejected write (`ValueError`, `TypeError`) must not leave any bytes in the file.
- **Sorting.** `keys()` sorts by Unicode code point. JavaScript sorts by UTF-16 code unit, which differs only for characters above U+FFFF.
- **Recovery** decodes keys as UTF-8 with `errors="replace"`, like Node's `toString`.
- The tests use `tempfile.mkdtemp` and remove the directory in `addCleanup`. Stores opened by a test are closed in cleanup even when the starter raises.
