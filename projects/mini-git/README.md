# Mini Git: a content-addressable object store

Implement the core of Git's storage model: blobs, trees and commits stored as zlib-compressed objects named by their SHA-1. The repository you write is a real Git repository: `git log`, `git cat-file` and `git fsck` can read it, and the tests check that when `git` is installed.

## Background

Git stores four kinds of objects in `objects/<first 2 hex chars>/<remaining 38 chars>`. Each file is the zlib **deflate** of:

```text
<type> <size in bytes>\0<content>
```

and the object's name is the SHA-1 of that same uncompressed byte string (header included).

| Type | Content |
|---|---|
| `blob` | the file's bytes |
| `tree` | a directory: a sequence of entries `<mode> <name>\0<20 raw bytes of the child's SHA-1>` |
| `commit` | text: `tree <sha>`, zero or more `parent <sha>`, `author`, `committer`, a blank line, then the message |

Example: the blob for the file `hello\n` is the SHA-1 of `"blob 6\0hello\n"`, which is `ce013625030ba8dba906f756967f9e9ca394464a`.

**Tree entries** use mode `100644` (file), `100755` (executable), `40000` (directory, no leading zero). Entries are sorted by name **as bytes**, except that directory names are compared as if they ended with `/`. So the file `a.txt` sorts before the directory `a` (because `.` is `0x2e` and `/` is `0x2f`).

**Commit format** (note the trailing newline on the message):

```text
tree 4b825dc642cb6eb9a060e54bf8d69288fbee4904
parent 1d0e4a2b...
author Ada Lovelace <ada@example.com> 1700000000 +0000
committer Ada Lovelace <ada@example.com> 1700000000 +0000

Initial commit
```

**Refs.** `refs/heads/main` is a text file holding the commit SHA and a newline. `HEAD` contains `ref: refs/heads/main\n`.

*Figure: Git stores content-addressed objects. A commit points to a tree and its parent, a tree points to blobs and subtrees, and every id is the SHA-1 of the object's bytes.*

```mermaid
flowchart TD
    REF["refs/heads/main"] --> C2["commit b7e2<br>message, author"]
    C2 -- "parent" --> C1["commit 91af"]
    C2 --> T2["tree 4c0d"]
    T2 --> B1["blob README.md"]
    T2 --> ST["tree src/"]
    ST --> B2["blob index.js"]
    C1 --> T1["tree 7a11"]
    T1 --> B1
```

## What to build

Node.js: edit `node/starter/index.mjs` (`npm run project -- mini-git`). The `dir` you pass in is the git directory itself (like a bare repository), for example `/tmp/demo.git`.

1. `hashObject(type, content)` returns the hex SHA-1 for `content` (string or Buffer) without writing anything.
2. `initRepo(dir)` creates `objects/`, `refs/heads/` and `HEAD` (`ref: refs/heads/main\n`) and returns a repo object `{ dir }`. Calling it on an existing repo must not destroy anything. Also write a minimal `config` file (`[core]\n\trepositoryformatversion = 0\n\tbare = true\n`) so Git accepts the directory.
3. `writeObject(repo, type, content)` stores the object (deflated) if it is not already present and returns its SHA. `readObject(repo, sha)` returns `{ type, content }`, verifying the header size and that the SHA of the data matches the name; throw `Error` for a missing object or a corrupt one.
4. `writeTree(repo, files)` where `files` is a nested map of paths to content: `{ 'README.md': 'hi', 'src/index.js': Buffer, 'bin/run.sh': { content: '#!/bin/sh\n', executable: true } }`. Create blobs and subtree objects and return the root tree SHA. An empty `files` gives Git's empty tree `4b825dc642cb6eb9a060e54bf8d69288fbee4904`. Reject paths that are empty, absolute, contain `..`, `.git` components, empty components or NUL bytes with `Error`. A path that is both a file and a directory prefix (`a` and `a/b`) is an error.
5. `readTree(repo, sha)` returns `[{ mode, name, sha }]` in stored order.
6. `commit(repo, { files, message, author, time, timezone = '+0000', branch = 'main' })` writes the tree, then a commit whose parent is the current tip of `branch` (none for the first commit), updates `refs/heads/<branch>`, and returns the commit SHA. `author` is `{ name, email }` (also used as the committer). `time` is Unix seconds (default: now). Names and emails must not contain `<`, `>` or newlines. The message gets a trailing `\n` if it lacks one.
7. `readCommit(repo, sha)` returns `{ tree, parents, author: { name, email, time, timezone }, committer: {...}, message }`.
8. `log(repo, branch = 'main')` returns the commits from the branch tip back through first parents, newest first, each `{ sha, ...readCommit }`. An unknown branch returns `[]`.
9. `readFileAt(repo, commitSha, path)` returns the file's Buffer or `undefined`.
10. `checkout(repo, commitSha, targetDir)` writes the commit's files (creating directories, setting `0o755` for executables) and returns the sorted list of relative file paths.

## Check with real Git

```bash
git --git-dir=/tmp/demo.git log --stat
git --git-dir=/tmp/demo.git fsck --strict
git --git-dir=/tmp/demo.git cat-file -p main^{tree}
```

## Tips

- `crypto.createHash('sha1')` for the hash, `zlib.deflateSync` / `inflateSync` for storage. Write objects atomically (temp file then rename) and skip writing if the file exists.
- A tree entry's SHA is 20 raw bytes, not hex: `Buffer.from(hex, 'hex')`.
- Build trees bottom-up: group paths by their first component, recurse for directories.
- Sort with `Buffer.compare` on the name bytes (+ `/` for directories).

## Stretch goals

Branches and `checkout` that switches `HEAD`, merge-base and a three-way merge, packfiles (delta compression), a `diff` of two trees, an index/staging area and `status`.
