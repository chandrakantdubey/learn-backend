# Files and atomic writes

Writing a file in place is not safe: if the process crashes halfway, the file is half old and half new, and a JSON config or a small database becomes unreadable. The standard fix is to write a **temporary file in the same directory**, flush it to disk, and **rename** it over the target. On POSIX systems a rename within one filesystem is atomic: readers see the old file or the new one, never a mix.

## Concepts

- `os.replace(tmp, target)` is atomic and overwrites on every platform. The temp file must be in the same directory (same filesystem).
- `f.flush()` moves Python's buffer to the OS. `os.fsync(f.fileno())` asks the OS to put it on disk. Without `fsync` a power loss can still lose the data.
- Clean up the temp file when anything fails, so failures leave no debris.
- An **exclusive create** (`os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY)`) fails if the file exists. That makes a simple cross-process lock file. Always remove the lock in `finally`.
- Distinguish "file does not exist" (`FileNotFoundError`, often fine) from every other error (permissions, corrupt content), which must not be hidden.

*Figure: the new content goes to a temp file in the same directory, is flushed to disk, and replaces the target with one atomic rename. A crash at any step leaves either the old file or the new one, never a mix.*

```mermaid
sequenceDiagram
    participant App
    participant FS as Filesystem
    App->>FS: create .tmp-x123.json in the same directory
    App->>FS: write the JSON
    App->>FS: fsync (data is on disk)
    App->>FS: close
    App->>FS: rename .tmp-x123.json over config.json (atomic)
    Note over FS: readers see the old or the new file
    alt any step fails
        App->>FS: delete the temp file, original untouched
    end
```

## Your task

- `read_json(path, fallback)` returns the parsed JSON. If the file does not exist return `fallback`. Any other error, including invalid JSON, propagates.
- `write_json_atomic(path, value)` writes `json.dumps(value, indent=2)` plus a trailing newline, atomically, using a temp file in the same directory (`tempfile.NamedTemporaryFile(dir=..., delete=False)` or `tempfile.mkstemp(dir=...)`), `fsync` and `os.replace`. If serialization or writing fails, the original file is untouched and no temp file remains. On success no temp file remains either.
- `with_file_lock(lock_path, fn)` creates `lock_path` exclusively, runs `fn()` and returns its result, then removes the lock even when `fn` raises. If the lock already exists raise `LockedError`.

## Run

```bash
npm run py -- check 03.02
```

Background: [Node.js version](../../../node/03-node/02-files-and-atomic-writes/README.md), [`os.replace`](https://docs.python.org/3/library/os.html#os.replace), [storage engines](../../../../guides/storage-engines.md).
