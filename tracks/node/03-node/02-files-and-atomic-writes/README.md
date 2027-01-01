# Files and atomic writes

If the process dies halfway through `writeFile`, the file on disk is a truncated mix of old and new content. Any state you persist to a plain file (a JSON store, a cache, a lockfile) needs a write that is all-or-nothing.

## Concepts

- Use `node:fs/promises`; the sync API blocks the event loop.
- `rename(2)` within one filesystem is atomic: readers see the old file or the new file, never a partial one.
- Atomic write recipe: write to a temp file in the *same directory*, `fsync` it, `rename` over the target.
- Opening with flag `wx` fails if the file exists. That gives you an exclusive-create primitive for locks.
- Errors carry a `code` (`ENOENT`, `EEXIST`, `EACCES`). Branch on `err.code`, not on the message text.

```js
import { writeFile, rename, open } from 'node:fs/promises';
const fh = await open(tmp, 'w');
await fh.writeFile(data);
await fh.sync();
await fh.close();
await rename(tmp, target);
```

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

- `readJson(path, fallback)` returns the parsed JSON. If the file does not exist return `fallback`. Any other error (including invalid JSON) is rethrown.
- `writeJsonAtomic(path, value)` writes pretty JSON (2-space indent, trailing newline) atomically. On failure the temp file is removed and the original is untouched. No `.tmp` file may remain on success.
- `withFileLock(lockPath, fn)` creates `lockPath` exclusively (`wx`), runs `fn`, then removes the lock even if `fn` throws. If the lock exists, throw an error whose `code` is `ELOCKED`.

## Run

```bash
npm run check -- 03.02
```

## Going deeper

[Node.js runtime guide](../../../../guides/node-runtime-guide.md).
