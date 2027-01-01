"""Mini Git: a content-addressable object store that real Git can read."""

from __future__ import annotations

import hashlib
import os
import re
import time as _time
import zlib
from dataclasses import dataclass, field
from typing import Callable, Optional, Union

EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904"

Content = Union[str, bytes]


class GitError(Exception):
    """Every failure: missing or corrupt objects, invalid paths, names and identities."""


@dataclass
class Repo:
    dir: str


@dataclass
class File:
    """A file in writeTree's input. Plain str or bytes values mean a regular file."""

    content: Content
    executable: bool = False


@dataclass
class GitObject:
    type: str
    content: bytes


@dataclass
class TreeEntry:
    mode: str
    name: str
    sha: str


@dataclass
class Identity:
    name: str
    email: str


@dataclass
class Signature:
    name: str
    email: str
    time: int
    timezone: str


@dataclass
class Commit:
    tree: str
    parents: list[str]
    author: Signature
    committer: Signature
    message: str
    sha: str = field(default="")


def _to_bytes(content: Content) -> bytes:
    return content.encode("utf-8") if isinstance(content, str) else bytes(content)


def _frame(type_: str, content: bytes) -> bytes:
    return f"{type_} {len(content)}".encode() + b"\0" + content


def _sha1(data: bytes) -> str:
    return hashlib.sha1(data).hexdigest()


def hash_object(type_: str, content: Content) -> str:
    """Return the hex SHA-1 of an object without writing it."""
    return _sha1(_frame(type_, _to_bytes(content)))


def init_repo(dir: str) -> Repo:
    """Create objects/, refs/heads/, HEAD and config. Existing files are kept."""
    os.makedirs(os.path.join(dir, "objects"), exist_ok=True)
    os.makedirs(os.path.join(dir, "refs", "heads"), exist_ok=True)
    head = os.path.join(dir, "HEAD")
    if not os.path.exists(head):
        with open(head, "w", encoding="utf-8") as f:
            f.write("ref: refs/heads/main\n")
    config = os.path.join(dir, "config")
    if not os.path.exists(config):
        with open(config, "w", encoding="utf-8") as f:
            f.write("[core]\n\trepositoryformatversion = 0\n\tbare = true\n")
    return Repo(dir)


def _object_path(repo: Repo, sha: str) -> str:
    return os.path.join(repo.dir, "objects", sha[:2], sha[2:])


def write_object(repo: Repo, type_: str, content: Content) -> str:
    """Store an object (zlib-deflated) unless it exists. Return its SHA."""
    data = _frame(type_, _to_bytes(content))
    sha = _sha1(data)
    path = _object_path(repo, sha)
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        tmp = f"{path}.{os.urandom(4).hex()}.tmp"
        fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o444)
        with os.fdopen(fd, "wb") as f:
            f.write(zlib.compress(data))
        os.replace(tmp, path)
    return sha


_SHA_RE = re.compile(r"[0-9a-f]{40}")


def read_object(repo: Repo, sha: str) -> GitObject:
    """Load and verify an object. Raise GitError if it is missing or corrupt."""
    if not isinstance(sha, str) or not _SHA_RE.fullmatch(sha):
        raise GitError(f"invalid object name {sha}")
    path = _object_path(repo, sha)
    if not os.path.exists(path):
        raise GitError(f"object {sha} not found")
    with open(path, "rb") as f:
        raw = f.read()
    try:
        data = zlib.decompress(raw)
    except zlib.error:
        raise GitError(f"object {sha} is corrupt (bad zlib data)") from None
    if _sha1(data) != sha:
        raise GitError(f"object {sha} is corrupt (hash mismatch)")
    nul = data.find(b"\0")
    header = data[:nul].decode("latin-1").split(" ") if nul >= 0 else []
    if len(header) != 2 or not header[1].isdigit():
        raise GitError(f"object {sha} is corrupt (bad header)")
    content = data[nul + 1:]
    if int(header[1]) != len(content):
        raise GitError(f"object {sha} is corrupt (size mismatch)")
    return GitObject(header[0], content)


def _validate_path(path: object) -> None:
    if not isinstance(path, str) or path == "" or path.startswith("/") or "\0" in path:
        raise GitError(f"invalid path {path!r}")
    for part in path.split("/"):
        if part in ("", ".", "..") or part.lower() == ".git":
            raise GitError(f"invalid path {path!r}")


@dataclass
class _Dir:
    children: dict = field(default_factory=dict)


@dataclass
class _Leaf:
    content: bytes
    executable: bool


def _build_tree(repo: Repo, node: dict) -> str:
    raw: list[tuple[bytes, bytes, bytes]] = []  # (sort key, "mode name\0", raw sha)
    for name, child in node.items():
        name_bytes = name.encode("utf-8")
        if isinstance(child, _Dir):
            mode, sha, key = b"40000", _build_tree(repo, child.children), name_bytes + b"/"
        else:
            mode = b"100755" if child.executable else b"100644"
            sha, key = write_object(repo, "blob", child.content), name_bytes
        raw.append((key, mode + b" " + name_bytes + b"\0", bytes.fromhex(sha)))
    raw.sort(key=lambda e: e[0])
    return write_object(repo, "tree", b"".join(header + sha for _, header, sha in raw))


def write_tree(repo: Repo, files: dict[str, Union[Content, File]]) -> str:
    """Write blobs and trees for a map of paths to contents. Return the root tree SHA."""
    root: dict = {}
    for path, value in files.items():
        _validate_path(path)
        parts = path.split("/")
        node = root
        for i, part in enumerate(parts[:-1]):
            child = node.setdefault(part, _Dir())
            if not isinstance(child, _Dir):
                raise GitError(f"{'/'.join(parts[:i + 1])} is both a file and a directory")
            node = child.children
        leaf = parts[-1]
        if leaf in node:
            raise GitError(f"{path} is both a file and a directory")
        spec = value if isinstance(value, File) else File(value)
        node[leaf] = _Leaf(_to_bytes(spec.content), bool(spec.executable))
    return _build_tree(repo, root)


def read_tree(repo: Repo, sha: str) -> list[TreeEntry]:
    """Return a tree's entries in stored order."""
    obj = read_object(repo, sha)
    if obj.type != "tree":
        raise GitError(f"{sha} is a {obj.type}, not a tree")
    content = obj.content
    entries: list[TreeEntry] = []
    pos = 0
    while pos < len(content):
        space = content.find(b" ", pos)
        nul = content.find(b"\0", space)
        if space < 0 or nul < 0 or nul + 21 > len(content):
            raise GitError(f"tree {sha} is corrupt (truncated entry)")
        entries.append(TreeEntry(
            content[pos:space].decode("latin-1"),
            content[space + 1:nul].decode("utf-8", errors="replace"),
            content[nul + 1:nul + 21].hex(),
        ))
        pos = nul + 21
    return entries


def _sanitize(value: object, what: str) -> str:
    if not isinstance(value, str) or re.search(r"[<>\n\0]", value) or value.strip() == "":
        raise GitError(f"invalid {what}")
    return value


_BRANCH_RE = re.compile(r"[A-Za-z0-9._/-]+")


def _ref_path(repo: Repo, branch: str) -> str:
    if not isinstance(branch, str) or not _BRANCH_RE.fullmatch(branch) or ".." in branch:
        raise GitError(f"invalid branch name {branch}")
    return os.path.join(repo.dir, "refs", "heads", *branch.split("/"))


def _branch_tip(repo: Repo, branch: str) -> Optional[str]:
    path = _ref_path(repo, branch)
    if not os.path.isfile(path):
        return None
    with open(path, encoding="utf-8") as f:
        return f.read().strip()


def commit(
    repo: Repo,
    files: dict[str, Union[Content, File]],
    message: str,
    author: Identity,
    time: Optional[int] = None,
    timezone: str = "+0000",
    branch: str = "main",
) -> str:
    """Write a tree and a commit on top of the branch tip and move the branch."""
    if time is None:
        time = int(_time.time())
    who = f"{_sanitize(author.name, 'author name')} <{_sanitize(author.email, 'author email')}> {time} {timezone}"
    parent = _branch_tip(repo, branch)
    tree = write_tree(repo, files)
    lines = [f"tree {tree}"]
    if parent:
        lines.append(f"parent {parent}")
    body = message[:-1] if message.endswith("\n") else message
    lines += [f"author {who}", f"committer {who}", "", body]
    sha = write_object(repo, "commit", "\n".join(lines) + "\n")
    path = _ref_path(repo, branch)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(sha + "\n")
    return sha


_PERSON_RE = re.compile(r"(.*) <(.*)> (\d+) ([+-]\d{4})")


def _parse_person(text: str) -> Signature:
    m = _PERSON_RE.fullmatch(text)
    if not m:
        raise GitError(f"malformed identity: {text}")
    return Signature(m.group(1), m.group(2), int(m.group(3)), m.group(4))


def read_commit(repo: Repo, sha: str) -> Commit:
    """Parse a commit object."""
    obj = read_object(repo, sha)
    if obj.type != "commit":
        raise GitError(f"{sha} is a {obj.type}, not a commit")
    text = obj.content.decode("utf-8", errors="replace")
    split = text.find("\n\n")
    if split < 0:
        raise GitError(f"commit {sha} is corrupt (no message separator)")
    result = Commit("", [], Signature("", "", 0, ""), Signature("", "", 0, ""), text[split + 2:], sha)
    for line in text[:split].split("\n"):
        key, _, value = line.partition(" ")
        if key == "tree":
            result.tree = value
        elif key == "parent":
            result.parents.append(value)
        elif key == "author":
            result.author = _parse_person(value)
        elif key == "committer":
            result.committer = _parse_person(value)
    return result


def log(repo: Repo, branch: str = "main") -> list[Commit]:
    """Walk first parents from the branch tip, newest first. Unknown branch: []."""
    out: list[Commit] = []
    sha = _branch_tip(repo, branch)
    while sha:
        c = read_commit(repo, sha)
        out.append(c)
        sha = c.parents[0] if c.parents else None
    return out


def _walk(repo: Repo, tree_sha: str, prefix: str, visit: Callable[[str, TreeEntry], None]) -> None:
    for e in read_tree(repo, tree_sha):
        path = f"{prefix}/{e.name}" if prefix else e.name
        if e.mode == "40000":
            _walk(repo, e.sha, path, visit)
        else:
            visit(path, e)


def read_file_at(repo: Repo, commit_sha: str, path: str) -> Optional[bytes]:
    """Return a file's bytes at a commit, or None if there is no such file."""
    found: list[bytes] = []

    def visit(p: str, e: TreeEntry) -> None:
        if p == path:
            found.append(read_object(repo, e.sha).content)

    _walk(repo, read_commit(repo, commit_sha).tree, "", visit)
    return found[0] if found else None


def checkout(repo: Repo, commit_sha: str, target_dir: str) -> list[str]:
    """Write a commit's files under target_dir. Return the sorted relative paths."""
    written: list[str] = []

    def visit(path: str, e: TreeEntry) -> None:
        full = os.path.join(target_dir, *path.split("/"))
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, "wb") as f:
            f.write(read_object(repo, e.sha).content)
        os.chmod(full, 0o755 if e.mode == "100755" else 0o644)
        written.append(path)

    _walk(repo, read_commit(repo, commit_sha).tree, "", visit)
    return sorted(written)
