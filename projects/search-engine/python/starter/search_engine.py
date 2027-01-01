"""Full-text search: an inverted index with BM25 ranking, a small query language, snippets and suggestions."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

STOP_WORDS = frozenset(
    "a an and are as at be but by for if in into is it no not of on or such that the their then there these they this to was will with".split()
)


@dataclass
class Token:
    term: str
    position: int  # index among all tokens, stop words included
    start: int  # character offset in the original string
    end: int  # exclusive; text[start:end] is the original spelling


@dataclass
class SearchResult:
    id: str
    score: float
    snippet: Optional[str] = None  # set only when snippets=True


@dataclass
class Stats:
    documents: int
    terms: int
    avg_doc_length: float


def tokenize(text: str) -> list[Token]:
    raise NotImplementedError("TODO: tokenize")


class Index:
    def __init__(self, k1: float = 1.2, b: float = 0.75):
        self.k1 = k1
        self.b = b

    def add(self, id: str, text: str) -> None:
        raise NotImplementedError("TODO: add")

    def remove(self, id: str) -> bool:
        raise NotImplementedError("TODO: remove")

    def search(self, query: str, limit: int = 10, snippets: bool = False) -> list[SearchResult]:
        raise NotImplementedError("TODO: search")

    def suggest(self, prefix: str, limit: int = 5) -> list[str]:
        raise NotImplementedError("TODO: suggest")

    def stats(self) -> Stats:
        raise NotImplementedError("TODO: stats")

    def serialize(self) -> str:
        raise NotImplementedError("TODO: serialize")


def create_index(k1: float = 1.2, b: float = 0.75) -> Index:
    return Index(k1, b)


def load_index(data: str) -> Index:
    raise NotImplementedError("TODO: load_index")
