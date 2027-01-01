# Mini Git in Go

Specification: [../README.md](../README.md). Edit the files in `starter/`.

```bash
npm run project -- mini-git --lang go              # your code
npm run project -- mini-git --lang go --reference  # the reference solution
```

The package is `minigit`. The tests run with `-race`.

## API

Standard library only: `crypto/sha1`, `compress/zlib`, `os`, `path/filepath`. Types, `EmptyTree` and the error values are provided. Functions wrap the errors with detail, so callers test with `errors.Is`.

| Specification (JavaScript) | Go |
|---|---|
| `hashObject(type, content)` | `HashObject(typ string, content []byte) string` |
| `initRepo(dir)` | `InitRepo(dir string) (*Repo, error)`; keeps files that already exist |
| `writeObject(repo, type, content)` | `(*Repo).WriteObject(typ string, content []byte) (string, error)` |
| `readObject(repo, sha)` | `(*Repo).ReadObject(sha string) (Object, error)`; wraps `ErrInvalidName`, `ErrNotFound` or `ErrCorrupt` |
| `writeTree(repo, files)` | `(*Repo).WriteTree(files map[string]File) (string, error)`; wraps `ErrInvalidPath` or `ErrPathConflict` |
| `readTree(repo, sha)` | `(*Repo).ReadTree(sha string) ([]TreeEntry, error)`; `ErrWrongType` for a non-tree |
| `commit(repo, { files, message, author, time, timezone, branch })` | `(*Repo).Commit(CommitOptions) (string, error)`; zero `Time` is now, default timezone `+0000`, default branch `main`; wraps `ErrInvalidIdentity` or `ErrInvalidBranch` |
| `readCommit(repo, sha)` | `(*Repo).ReadCommit(sha string) (CommitInfo, error)` |
| `log(repo, branch)` | `(*Repo).Log(branch string) ([]CommitInfo, error)`; `""` means `main`; an unknown branch gives an empty list |
| `readFileAt(repo, sha, path)` | `(*Repo).ReadFileAt(commitSHA, path string) ([]byte, bool, error)`; the bool is false when the file does not exist |
| `checkout(repo, sha, targetDir)` | `(*Repo).Checkout(commitSHA, targetDir string) ([]string, error)` |

## Notes

- Go randomizes map iteration. Sort paths and tree entries yourself so that the same input always gives the same tree SHA.
- Tree entries sort by name with a directory compared as if its name ended in `/`.
- Raw SHA-1 bytes inside trees: `hex.DecodeString` and `hex.EncodeToString`.
- Write objects to a temporary file in the same directory and `os.Rename` it into place.
- The suite runs `git fsck`, `git log` and `git show` against your repository and skips them with a reason when `git` is not installed.
