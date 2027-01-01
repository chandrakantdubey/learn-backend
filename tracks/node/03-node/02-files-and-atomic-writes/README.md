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
