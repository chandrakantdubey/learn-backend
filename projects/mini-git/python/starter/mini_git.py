"""Mini Git: a content-addressable object store that real Git can read.

Implement every function below. The types and GitError are provided.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Optional, Union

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


def hash_object(type_: str, content: Content) -> str:
    """Return the hex SHA-1 of "<type> <size>\\0<content>" without writing anything."""
    raise NotImplementedError("TODO: hash_object")


def init_repo(dir: str) -> Repo:
    """Create objects/, refs/heads/, HEAD and config. Never overwrite existing files."""
    raise NotImplementedError("TODO: init_repo")


def write_object(repo: Repo, type_: str, content: Content) -> str:
    """Store the object zlib-deflated under objects/xx/yyyy unless it exists. Return its SHA."""
    raise NotImplementedError("TODO: write_object")


def read_object(repo: Repo, sha: str) -> GitObject:
    """Load an object and verify it. Raise GitError if it is missing, invalid or corrupt."""
    raise NotImplementedError("TODO: read_object")


def write_tree(repo: Repo, files: dict[str, Union[Content, File]]) -> str:
    """Write blobs and trees for a map of paths to contents. Return the root tree SHA."""
    raise NotImplementedError("TODO: write_tree")


def read_tree(repo: Repo, sha: str) -> list[TreeEntry]:
    """Return a tree's entries in stored order."""
    raise NotImplementedError("TODO: read_tree")


def commit(
    repo: Repo,
    files: dict[str, Union[Content, File]],
    message: str,
    author: Identity,
    time: Optional[int] = None,
    timezone: str = "+0000",
    branch: str = "main",
) -> str:
    """Write a tree and a commit on top of the branch tip, move the branch, return the SHA."""
    raise NotImplementedError("TODO: commit")


def read_commit(repo: Repo, sha: str) -> Commit:
    """Parse a commit object."""
    raise NotImplementedError("TODO: read_commit")


def log(repo: Repo, branch: str = "main") -> list[Commit]:
    """Walk first parents from the branch tip, newest first. An unknown branch gives []."""
    raise NotImplementedError("TODO: log")


def read_file_at(repo: Repo, commit_sha: str, path: str) -> Optional[bytes]:
    """Return a file's bytes at a commit, or None if there is no such file."""
    raise NotImplementedError("TODO: read_file_at")


def checkout(repo: Repo, commit_sha: str, target_dir: str) -> list[str]:
    """Write a commit's files under target_dir. Return the sorted relative paths."""
    raise NotImplementedError("TODO: checkout")
