# Safe file uploads

An upload is attacker-controlled in every part: the file name, the declared `Content-Type`, the size, and for archives the names and sizes inside. Lesson [07.05](../05-untrusted-input/README.md) showed how to keep one user-supplied path inside a directory (`safe_join`). This lesson covers what is specific to uploads. The server never uses the client's file name to store anything, decides the type from the bytes, stops reading a body that is too large while it is still arriving, and unpacks an archive without letting it write outside its folder or fill the disk.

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

Everything is in `exercise.py`. Python's standard library already reads ZIP files (`zipfile`), so you write the checks around it. `UploadError` and `ArchiveError` are provided: each has a `code` attribute.

`zipfile.ZipFile(io.BytesIO(data)).infolist()` gives one `ZipInfo` per entry. The fields you need are `filename`, `file_size` (uncompressed), `compress_size`, `create_system` and `external_attr`. The Unix mode is `external_attr >> 16` when `create_system == 3`, and `0` otherwise. `file_size` and `compress_size` are values the archive claims, and an attacker chooses them.

### `storage_name(kind, random)`

`kind` is `"png"`, `"jpeg"`, `"pdf"` or `"zip"`. `random` is `bytes` of exactly 16 (the caller passes `os.urandom(16)`, and tests pass fixed bytes). Return the 32 lowercase hex characters of `random`, a dot, and the extension: `png`, `jpg`, `pdf` or `zip`. Raise `ValueError` for any other `kind` or any other type or length of `random`.

### `sanitize_display_name(name)`

Return a name that is safe to show, in this order:

1. Keep only what follows the last `/` or `\`.
2. Replace each run of spaces, tabs, `\r` and `\n` with one space.
3. Remove the control characters U+0000 to U+001F and U+007F to U+009F, and the invisible or bidirectional characters U+200B to U+200F, U+202A to U+202E, U+2066 to U+2069 and U+FEFF.
4. Replace each of `< > : " | ? *` with `_`.
5. Remove spaces and dots from both ends (this also removes a leading dot, so `.htaccess` becomes `htaccess`).
6. Keep at most 100 code points, then remove spaces and dots from the end again.
7. If nothing is left, return `"upload"`.

Examples: `"../../etc/passwd"` gives `"passwd"`, `"C:\\Users\\ann\\a b.png"` gives `"a b.png"`, `"<img src=x>.png"` gives `"_img src=x_.png"`, `".."` gives `"upload"`.

### `detect_type(data)`

`data` is `bytes` (or `bytearray`) holding at least the start of the file. Return `"png"`, `"jpeg"`, `"pdf"` or `"zip"` when it starts with the signature above (ZIP: either `PK\x03\x04` or `PK\x05\x06`), otherwise `None`. A signature must be complete: a PNG cut after 7 bytes is `None`. The signature must be at offset 0, so `b" %PDF-1.4"` is `None`. Anything that is not `bytes` or `bytearray` (including `str`) is `None`.

### `validate_upload(declared_type, data)`

Return `detect_type(data)` if the declared type agrees. The MIME types are `image/png`, `image/jpeg`, `application/pdf` and `application/zip` (`application/x-zip-compressed` is accepted as an alias for ZIP). Compare the declared type after cutting everything from the first `;`, trimming and lower-casing it. `None` counts as the empty string. Raise `UploadError` with

- `code == "unsupported"` if `detect_type(data)` is `None`. This check comes first, whatever was declared.
- `code == "mismatch"` if the content is a supported type but the declared type is different, empty or `application/octet-stream`.

### `read_limited(chunks, max_bytes)`

`chunks` is an iterator of `bytes` (a generator that reads a socket, for example). Return all bytes joined as `bytes`. Exactly `max_bytes` bytes is allowed. As soon as the running total exceeds `max_bytes`, raise `UploadError` with `code == "too_large"` without pulling another chunk, and close the iterator if it has a `close()` method (generators do).

### `safe_entry_name(name)`

Return the normalized relative name for an archive entry, or raise `ArchiveError` with `code == "path"`.

- Treat `\` as `/`. Split on `/`, skip empty and `.` parts, and let a `..` part remove the previous part. A `..` with nothing before it escapes the destination and is rejected.
- Reject: an empty string, a NUL character, a name starting with `/` (after converting `\`), a name starting with a drive letter (`C:`), and a name with no parts left after normalization (`.`, `./`, `/`, `a/..`).
- Keep one trailing `/` when the original name ended with `/` (a directory entry). So `"./dir//a.txt"` gives `"dir/a.txt"`, `"a/../b.txt"` gives `"b.txt"`, `"dir\\a.txt"` gives `"dir/a.txt"`, `"dir/"` gives `"dir/"`, and `"..hidden"` is fine.

### `extract_zip(zip_data, dest_dir, *, max_entries=100, max_total_bytes=10 * 1024 * 1024, max_ratio=100)`

`zip_data` is `bytes`. Extract into `dest_dir` (create it if needed) and return the list of normalized file names written, in archive order (directories are created but not listed).

Check all entries, in archive order, **before** reading or writing any content. Raise `ArchiveError` with these codes:

| `code` | When |
|---|---|
| `"entries"` | the archive has more than `max_entries` entries (directories count). Check this first, before looking at any entry. |
| `"path"` | `safe_entry_name` rejects the name |
| `"symlink"` | the entry's Unix mode has file type symlink, `(mode & 0o170000) == 0o120000` |
| `"duplicate"` | two entries have the same normalized name (ignore a trailing `/`, so `a` and `a/` collide, and so do `a.txt` and `./a.txt`) |
| `"ratio"` | `file_size > 0` and `compress_size` is `0`, or `file_size / compress_size > max_ratio`. This is checked per entry. |
| `"size"` | the running sum of the entries' `file_size` exceeds `max_total_bytes` |

Then read every file and write it in exclusive-create mode (`"xb"`, never overwrite). Read at most `file_size + 1` bytes from each entry and raise `ArchiveError("size")` if the entry does not have exactly `file_size` bytes. Create parent directories as needed and create directory entries. A rejected archive must leave `dest_dir` without any file. As defense in depth, verify before each write that the resolved target is still inside `dest_dir` (compare with `root + os.sep`).

## Run

```bash
npm run py -- check 07.10
```

## Going deeper

- Store uploads outside the web root, or in object storage, and serve them with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff` from a different origin than your application.
- `zipfile` verifies each entry's CRC when you read it to the end and raises `zipfile.BadZipFile` on a mismatch. Decide how your service reports that.
- `ZipFile.extractall` sanitizes some names for you, but it does not limit entry count, total size or ratio. Do the checks yourself, then write.
- Stretch: write a streaming extractor that never holds more than one entry in memory, or reject names that differ only in case (they collide on macOS and Windows).

Other languages: [Node.js](../../../node/07-security/10-safe-uploads/README.md), [Go](../../../go/07-security/10-safe-uploads/README.md). Handbook part: [Security](../../../../curriculum/security/README.md). Related: [identity and authorization](../../../../guides/identity-and-authorization.md).
