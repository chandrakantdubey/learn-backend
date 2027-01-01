# Mini Git in Python

Specification: [../README.md](../README.md). Edit `starter/mini_git.py`.

```bash
npm run project -- mini-git --lang python              # your code
npm run project -- mini-git --lang python --reference  # the reference solution
```

## API

Standard library only: `hashlib`, `zlib`, `os`, `time`. The types, `EMPTY_TREE` and `GitError` are provided. Every failure raises `GitError`: a missing, invalid or corrupt object, a bad path, a path that is both a file and a directory, an invalid identity or an invalid branch name.

| Specification (JavaScript) | Python |
|---|---|
| `hashObject(type, content)` | `hash_object(type_: str, content: str \| bytes) -> str` |
| `initRepo(dir)` | `init_repo(dir: str) -> Repo`; keeps files that already exist |
| `writeObject(repo, type, content)` | `write_object(repo, type_, content) -> str` |
| `readObject(repo, sha)` | `read_object(repo, sha) -> GitObject(type, content: bytes)` |
| `writeTree(repo, files)` | `write_tree(repo, files: dict) -> str`; a value is `str`, `bytes` or `File(content, executable=False)` |
| `readTree(repo, sha)` | `read_tree(repo, sha) -> list[TreeEntry(mode, name, sha)]` |
| `commit(repo, { files, message, author, time, timezone, branch })` | `commit(repo, files, message, author: Identity, time=None, timezone="+0000", branch="main") -> str`; `time` is Unix seconds, `None` means now |
| `readCommit(repo, sha)` | `read_commit(repo, sha) -> Commit` with `tree`, `parents`, `author`, `committer` (`Signature(name, email, time, timezone)`), `message` (ends with a newline) and `sha` |
| `log(repo, branch)` | `log(repo, branch="main") -> list[Commit]`; an unknown branch gives `[]` |
| `readFileAt(repo, sha, path)` | `read_file_at(repo, commit_sha, path) -> bytes \| None` |
| `checkout(repo, sha, targetDir)` | `checkout(repo, commit_sha, target_dir) -> list[str]`, sorted relative paths |

## Notes

- Hash and write bytes, not text: encode `str` content as UTF-8 and keep file contents as `bytes`.
- `zlib.compress` output is valid for Git. Write the object to a temporary file in the same directory and `os.replace` it, so a reader never sees a partial file.
- Tree entries sort by name with a directory compared as if its name ended in `/`. Compare the encoded `bytes`.
- Raw SHA-1 bytes inside trees: `bytes.fromhex(sha)` and `.hex()`.
- The suite runs `git fsck`, `git log` and `git show` against your repository and is skipped with a reason when `git` is not installed.
