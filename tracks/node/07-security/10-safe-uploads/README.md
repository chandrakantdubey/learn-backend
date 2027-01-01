# Safe file uploads

An upload is attacker-controlled in every part: the file name, the declared `Content-Type`, the size, and for archives the names and sizes inside. Lesson [07.05](../05-untrusted-input/README.md) showed how to keep one user-supplied path inside a directory (`safeJoin`). This lesson covers what is specific to uploads. The server never uses the client's file name to store anything, decides the type from the bytes, stops reading a body that is too large while it is still arriving, and unpacks an archive without letting it write outside its folder or fill the disk.

## Concepts

- **Storage name.** Generate it yourself: random bytes in hex plus an extension that you choose from the *detected* type. A client name such as `../../app.js`, `x.php` or `CON` then cannot influence a path. Keep the original name only as data for display.
- **Display name.** If you show or return the original name (a `Content-Disposition` header, an HTML page, a log line), reduce it first: keep the last path component (both `/` and `\`), drop control and invisible characters, replace characters that are special in file systems or HTML, and trim leading and trailing spaces and dots. A right-to-left override (U+202E) makes `evil\u202Egpj.exe` display as `evilexe.jpg`.
- **Magic bytes.** The `Content-Type` header and the file extension are claims. The first bytes of the content are a much better signal: PNG starts with `89 50 4E 47 0D 0A 1A 0A`, JPEG with `FF D8 FF`, PDF with `%PDF-`, ZIP with `PK\x03\x04` (`PK\x05\x06` for an empty archive). Sniffing is not validation: a file can have a valid header and a malicious body, and formats built on ZIP (docx, jar, apk) also start with `PK`. Re-encode images and scan documents if the risk justifies it.
- **Size limits while streaming.** A `Content-Length` header can be absent or false. Count the bytes as they arrive and abort at the limit, so a 10 GB body never reaches memory or disk.
- **Zip slip.** Entry names in an archive are just strings. `../../etc/cron.d/x` or `/etc/cron.d/x` written naively escapes the destination folder. Normalize each name and reject it if it is absolute, has a drive letter, or still climbs out with `..`. Treat `\` as a separator, because Windows tools write it and some extractors honor it.
- **Symlinks.** An entry whose Unix mode says "symbolic link" can point anywhere. If a later entry is written "through" it, the file lands outside the folder. Reject such entries.
- **Zip bombs.** A 40 KB archive can inflate to gigabytes because deflate compresses repetition by about 1000:1. Limit the entry count, the total uncompressed size and the compression ratio. The sizes in the headers are written by the attacker, so the real extraction must also stay within what was declared.
- **All or nothing.** Check every entry before you write the first file, so a rejected archive leaves nothing behind.

## Your task

Everything is in `exercise.mjs`. Node.js has no ZIP reader, so the file contains `readZip(buffer)`, a minimal reader for the central directory that supports stored and deflate entries. Do not change it. It returns one object per entry:

```js
{ name, size, compressedSize, method, mode, read() }
```

`size` and `compressedSize` are the values the archive claims. `mode` is the Unix mode (for example `0o120777` for a symlink, `0o100644` for a file) or `0` if the archive was not made on Unix. `read()` returns a `Buffer` with the inflated content and throws an error with `code: 'EZIP_FORMAT'` unless it is exactly `size` bytes. It does not look at names, modes or limits. Those checks are your job.

### `storageName(kind, random)`

`kind` is `'png'`, `'jpeg'`, `'pdf'` or `'zip'`. `random` is a `Uint8Array` or `Buffer` of exactly 16 bytes (the caller passes `crypto.randomBytes(16)`, and tests pass fixed bytes). Return the 32 lowercase hex characters of `random`, a dot, and the extension: `png`, `jpg`, `pdf` or `zip`. Throw an `Error` for any other `kind` (including `'__proto__'`) or any other length of `random`.

### `sanitizeDisplayName(name)`

Return a name that is safe to show, in this order:

1. Keep only what follows the last `/` or `\`.
2. Replace each run of spaces, tabs, `\r` and `\n` with one space.
3. Remove the control characters U+0000 to U+001F and U+007F to U+009F, and the invisible or bidirectional characters U+200B to U+200F, U+202A to U+202E, U+2066 to U+2069 and U+FEFF.
4. Replace each of `< > : " | ? *` with `_`.
5. Remove spaces and dots from both ends (this also removes a leading dot, so `.htaccess` becomes `htaccess`).
6. Keep at most 100 code points (not UTF-16 units), then remove spaces and dots from the end again.
7. If nothing is left, return `'upload'`.

Examples: `'../../etc/passwd'` gives `'passwd'`, `'C:\\Users\\ann\\a b.png'` gives `'a b.png'`, `'<img src=x>.png'` gives `'_img src=x_.png'`, `'..'` gives `'upload'`.

### `detectType(data)`

`data` is a `Buffer` or `Uint8Array` holding at least the start of the file. Return `'png'`, `'jpeg'`, `'pdf'` or `'zip'` when it starts with the signature above (ZIP: either `PK\x03\x04` or `PK\x05\x06`), otherwise `null`. A signature must be complete: a PNG cut after 7 bytes is `null`. The signature must be at offset 0, so `' %PDF-1.4'` is `null`. Anything that is not a `Uint8Array` is `null`.

### `validateUpload(declaredType, data)`

Return `detectType(data)` if the declared type agrees. The MIME types are `image/png`, `image/jpeg`, `application/pdf` and `application/zip` (`application/x-zip-compressed` is accepted as an alias for ZIP). Compare the declared type after cutting everything from the first `;`, trimming and lower-casing it. A missing declared type (`undefined`) is the empty string. Throw an `Error` with

- `code: 'EUPLOAD_UNSUPPORTED'` if `detectType(data)` is `null`. This check comes first, whatever was declared.
- `code: 'EUPLOAD_MISMATCH'` if the content is a supported type but the declared type is different, empty or `application/octet-stream`.

### `readLimited(source, maxBytes)`

`source` is an async iterable of `Buffer` or `Uint8Array` chunks (a request stream is one). Return a promise for a `Buffer` with all bytes. Exactly `maxBytes` bytes is allowed. As soon as the running total exceeds `maxBytes`, reject with an `Error` with `code: 'EUPLOAD_TOO_LARGE'` without pulling another chunk (leaving a `for await` loop releases the source).

### `safeEntryName(name)`

Return the normalized relative name for an archive entry, or throw an `Error` with `code: 'EZIP_PATH'`.

- Treat `\` as `/`. Split on `/`, skip empty and `.` parts, and let a `..` part remove the previous part. A `..` with nothing before it escapes the destination and is rejected.
- Reject: an empty string, a NUL byte, a name starting with `/` (after converting `\`), a name starting with a drive letter (`C:`), and a name with no parts left after normalization (`.`, `./`, `/`, `a/..`).
- Keep one trailing `/` when the original name ended with `/` (a directory entry). So `'./dir//a.txt'` gives `'dir/a.txt'`, `'a/../b.txt'` gives `'b.txt'`, `'dir\\a.txt'` gives `'dir/a.txt'`, `'dir/'` gives `'dir/'`, and `'..hidden'` is fine.

### `extractZip(zipData, destDir, limits = {})`

`zipData` is a `Buffer`. `limits` has `maxEntries` (default 100), `maxTotalBytes` (default 10 MiB) and `maxRatio` (default 100). Extract into `destDir` (create it if needed) and resolve to the list of normalized file names written, in archive order (directories are created but not listed).

Check all entries, in archive order, **before** reading or writing any content. Throw an `Error` with these codes:

| `code` | When |
|---|---|
| `EZIP_ENTRIES` | the archive has more than `maxEntries` entries (directories count). Check this first, before looking at any entry. |
| `EZIP_PATH` | `safeEntryName` rejects the name |
| `EZIP_SYMLINK` | the entry's mode has file type symlink, `(mode & 0o170000) === 0o120000` |
| `EZIP_DUPLICATE` | two entries have the same normalized name (ignore a trailing `/`, so `a` and `a/` collide, and so do `a.txt` and `./a.txt`) |
| `EZIP_RATIO` | `size > 0` and `compressedSize` is `0`, or `size / compressedSize > maxRatio`. This is checked per entry. |
| `EZIP_SIZE` | the running sum of the entries' `size` exceeds `maxTotalBytes` |

Then read the content of every file with `read()` and write it with mode `wx` (never overwrite). Create parent directories as needed and create directory entries. A rejected archive must leave `destDir` without any file. As defense in depth, verify before each write that the resolved target is still inside `destDir` (compare with `root + path.sep`).

## Run

```bash
npm run node -- check 07.10
```

## Going deeper

- Store uploads outside the web root, or in object storage, and serve them with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff` from a different origin than your application.
- `zlib.crc32` is available in Node 22. Verify the CRC of each entry.
- Stretch: handle ZIP64 archives, write a streaming extractor that never holds more than one entry in memory.
- Stretch: allow an archive to contain directories only inside an allowed list of prefixes, or reject names that differ only in case (they collide on macOS and Windows).

Other languages: [Python](../../../python/07-security/10-safe-uploads/README.md), [Go](../../../go/07-security/10-safe-uploads/README.md). Handbook part: [Security](../../../../curriculum/security/README.md). Related: [identity and authorization](../../../../guides/identity-and-authorization.md).
