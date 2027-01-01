# Files and atomic writes

Writing a file in place is not safe: if the process crashes halfway, the file is half old and half new, and a JSON config or a small database becomes unreadable. The standard fix is to write a **temporary file in the same directory**, flush it to disk, and **rename** it over the target. On POSIX systems `os.Rename` within one filesystem is atomic: readers see the old file or the new one, never a mix.

## Concepts

- `os.CreateTemp(dir, pattern)` creates a uniquely named file. Use the target's own directory so the rename stays on one filesystem.
- `f.Sync()` asks the OS to put the data on disk. Without it a power loss can lose the write even after the rename.
- Clean up the temp file on every failure path (`defer` with a flag is a common pattern).
- `os.OpenFile(path, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o600)` fails with `fs.ErrExist` if the file exists, which makes a simple lock file. Remove it with `defer`.
- `errors.Is(err, fs.ErrNotExist)` separates "file missing" (often fine) from real failures.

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

- `ReadJSON(path string, dst any) (found bool, err error)` decodes the file into `dst`. A missing file returns `false, nil` and leaves `dst` unchanged. Any other error, including invalid JSON, is returned.
- `WriteJSONAtomic(path string, v any) error` writes `json.MarshalIndent(v, "", "  ")` plus a trailing newline atomically: temp file in the same directory, `Sync`, `Close`, `os.Rename`. If marshalling or writing fails, the original file is untouched and no temp file remains. No temp file remains on success either.
- `WithFileLock(lockPath string, fn func() error) error` creates `lockPath` exclusively, runs `fn`, and removes the lock afterwards even if `fn` fails or panics. It returns `fn`'s error. If the lock exists, return `ErrLocked` without calling `fn`.

## Run

```bash
npm run go -- check 03.02
```

Background: [Node.js version](../../../node/03-node/02-files-and-atomic-writes/README.md), [`os`](https://pkg.go.dev/os), [storage engines](../../../../guides/storage-engines.md).
