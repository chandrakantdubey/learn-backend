# Safe file uploads

An upload is attacker-controlled in every part: the file name, the declared `Content-Type`, the size, and for archives the names and sizes inside. Lesson [07.05](../05-untrusted-input/README.md) showed how to keep one user-supplied path inside a directory (`SafeJoin`). This lesson covers what is specific to uploads. The server never uses the client's file name to store anything, decides the type from the bytes, stops reading a body that is too large while it is still arriving, and unpacks an archive without letting it write outside its folder or fill the disk.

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

Everything is in `exercise.go` (package `lesson`). Go's standard library already reads ZIP files (`archive/zip`), so you write the checks around it. The error variables and `ZipLimits` are provided. Return errors so that `errors.Is(err, ErrX)` is true (wrap with `fmt.Errorf("%w: ...", ErrX)` to add detail).

`zip.NewReader(bytes.NewReader(data), int64(len(data)))` gives `Reader.File`, one `*zip.File` per entry. The fields you need are `Name`, `UncompressedSize64`, `CompressedSize64` and `Mode()` (an `os.FileMode` with `os.ModeSymlink` set for a symlink entry). The sizes are values the archive claims, and an attacker chooses them. Depending on the `GODEBUG=zipinsecurepath` setting, `NewReader` can return a usable reader together with `zip.ErrInsecurePath`. Do not rely on it: your own name check must catch those names, so treat `zip.ErrInsecurePath` as non-fatal.

### `StorageName(kind string, random []byte) (string, error)`

`kind` is `"png"`, `"jpeg"`, `"pdf"` or `"zip"`. `random` is exactly 16 bytes (the caller passes bytes from `crypto/rand`, and tests pass fixed bytes). Return the 32 lowercase hex characters of `random`, a dot, and the extension: `png`, `jpg`, `pdf` or `zip`. Return an error wrapping `ErrBadInput` for any other `kind` or any other length.

### `SanitizeDisplayName(name string) string`

Return a name that is safe to show, in this order:

1. Keep only what follows the last `/` or `\`.
2. Replace each run of spaces, tabs, `\r` and `\n` with one space.
3. Remove the control characters U+0000 to U+001F and U+007F to U+009F, and the invisible or bidirectional characters U+200B to U+200F, U+202A to U+202E, U+2066 to U+2069 and U+FEFF. (A removed character does not merge the whitespace runs on either side: `"a \x00 b"` gives `"a  b"`.)
4. Replace each of `< > : " | ? *` with `_`.
5. Remove spaces and dots from both ends (this also removes a leading dot, so `.htaccess` becomes `htaccess`).
6. Keep at most 100 runes, then remove spaces and dots from the end again.
7. If nothing is left, return `"upload"`.

Examples: `"../../etc/passwd"` gives `"passwd"`, `` `C:\Users\ann\a b.png` `` gives `"a b.png"`, `"<img src=x>.png"` gives `"_img src=x_.png"`, `".."` gives `"upload"`.

### `DetectType(data []byte) string`

`data` holds at least the start of the file. Return `"png"`, `"jpeg"`, `"pdf"` or `"zip"` when it starts with the signature above (ZIP: either `PK\x03\x04` or `PK\x05\x06`), otherwise `""`. A signature must be complete: a PNG cut after 7 bytes is `""`. The signature must be at offset 0, so `" %PDF-1.4"` is `""`.

### `ValidateUpload(declaredType string, data []byte) (string, error)`

Return `DetectType(data)` if the declared type agrees. The MIME types are `image/png`, `image/jpeg`, `application/pdf` and `application/zip` (`application/x-zip-compressed` is accepted as an alias for ZIP). Compare the declared type after cutting everything from the first `;`, trimming and lower-casing it. An empty string means "not declared". Return

- an error wrapping `ErrUnsupportedType` if `DetectType(data)` is `""`. This check comes first, whatever was declared.
- an error wrapping `ErrTypeMismatch` if the content is a supported type but the declared type is different, empty or `application/octet-stream`.

### `ReadLimited(r io.Reader, maxBytes int64) ([]byte, error)`

Return all bytes of `r`. Exactly `maxBytes` bytes is allowed. If `r` has more, return `ErrTooLarge` after reading at most `maxBytes+1` bytes from it in total (the test reader fails if you read on). An error returned by `r` is returned as it is.

### `SafeEntryName(name string) (string, error)`

Return the normalized relative name for an archive entry, or an error wrapping `ErrUnsafeEntry`.

- Treat `\` as `/`. Split on `/`, skip empty and `.` parts, and let a `..` part remove the previous part. A `..` with nothing before it escapes the destination and is rejected.
- Reject: an empty string, a NUL byte, a name starting with `/` (after converting `\`), a name starting with a drive letter (`C:`), and a name with no parts left after normalization (`.`, `./`, `/`, `a/..`).
- Keep one trailing `/` when the original name ended with `/` (a directory entry). So `"./dir//a.txt"` gives `"dir/a.txt"`, `"a/../b.txt"` gives `"b.txt"`, `` `dir\a.txt` `` gives `"dir/a.txt"`, `"dir/"` gives `"dir/"`, and `"..hidden"` is fine.

### `ExtractZip(zipData []byte, destDir string, limits ZipLimits) ([]string, error)`

Extract into `destDir` (create it if needed) and return the normalized file names written, in archive order (directories are created but not listed). A zero field of `limits` means its default: `MaxEntries` 100, `MaxTotalBytes` 10 MiB, `MaxRatio` 100.

Check all entries, in archive order, **before** reading or writing any content. Return an error wrapping:

| Error | When |
|---|---|
| `ErrTooManyEntries` | the archive has more than `MaxEntries` entries (directories count). Check this first, before looking at any entry. |
| `ErrUnsafeEntry` | `SafeEntryName` rejects the name |
| `ErrSymlink` | `f.Mode()&os.ModeSymlink != 0` |
| `ErrDuplicateEntry` | two entries have the same normalized name (ignore a trailing `/`, so `a` and `a/` collide, and so do `a.txt` and `./a.txt`) |
| `ErrCompressionRatio` | `UncompressedSize64 > 0` and `CompressedSize64` is `0`, or `UncompressedSize64 > MaxRatio * CompressedSize64`. This is checked per entry. |
| `ErrArchiveTooLarge` | the running sum of `UncompressedSize64` exceeds `MaxTotalBytes` |

Then read every file and write it with `os.O_EXCL` (never overwrite). Read at most `UncompressedSize64+1` bytes from each entry (`io.LimitReader`) and return `ErrArchiveTooLarge` if the entry does not have exactly `UncompressedSize64` bytes. Create parent directories as needed and create directory entries. A rejected archive must leave `destDir` without any file. As defense in depth, verify before each write that the joined target is still inside the absolute `destDir` (compare with `root + string(filepath.Separator)`).

## Run

```bash
npm run go -- check 07.10
```

## Going deeper

- Store uploads outside the web root, or in object storage, and serve them with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff` from a different origin than your application.
- In an HTTP handler, wrap the body with `http.MaxBytesReader` so the server also closes the connection, and use `http.DetectContentType` only as a second opinion: it sniffs by the WHATWG rules and knows more types than you need.
- Stretch: write a streaming extractor that never holds more than one entry in memory, or reject names that differ only in case (they collide on macOS and Windows).

Other languages: [Node.js](../../../node/07-security/10-safe-uploads/README.md), [Python](../../../python/07-security/10-safe-uploads/README.md). Handbook part: [Security](../../../../curriculum/security/README.md). Related: [identity and authorization](../../../../guides/identity-and-authorization.md).
