"""Full-text search: an inverted index with BM25 ranking, a small query language, snippets and suggestions."""

from __future__ import annotations

import json
import math
import re
from dataclasses import dataclass
from typing import Optional

STOP_WORDS = frozenset(
    "a an and are as at be but by for if in into is it no not of on or such that the their then there these they this to was will with".split()
)

# A run of letters or digits in any script. \w without the underscore is
# "isalnum()" for str patterns, which matches \p{L} and \p{N}.
_WORD = re.compile(r"[^\W_]+")
_CLAUSE = re.compile(r'([+-]?)(?:"([^"]*)"|(\S+))')
_ESCAPES = {"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}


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
    tokens = []
    for position, m in enumerate(_WORD.finditer(text)):
        term = m.group().lower()
        if term not in STOP_WORDS:
            tokens.append(Token(term, position, m.start(), m.end()))
    return tokens


def _escape(s: str) -> str:
    return "".join(_ESCAPES.get(c, c) for c in s)


@dataclass
class _Clause:
    mode: str  # "must", "not" or "should"
    terms: list[tuple[str, int]]  # (term, offset from the first term)


def _parse_query(query: str) -> list[_Clause]:
    clauses = []
    seen = set()
    for m in _CLAUSE.finditer(query):
        text = m.group(2) if m.group(2) is not None else m.group(3)
        tokens = tokenize(text)
        if not tokens:
            continue
        base = tokens[0].position
        mode = "must" if m.group(1) == "+" else "not" if m.group(1) == "-" else "should"
        terms = [(t.term, t.position - base) for t in tokens]
        key = (mode, tuple(terms))
        if key not in seen:
            seen.add(key)
            clauses.append(_Clause(mode, terms))
    return clauses


class _Doc:
    __slots__ = ("text", "length", "terms")

    def __init__(self, text: str, length: int, terms: set[str]):
        self.text = text
        self.length = length
        self.terms = terms


class Index:
    def __init__(self, k1: float = 1.2, b: float = 0.75):
        self.k1 = k1
        self.b = b
        self._postings: dict[str, dict[str, list[int]]] = {}
        self._docs: dict[str, _Doc] = {}
        self._total_length = 0

    def remove(self, id: str) -> bool:
        doc = self._docs.pop(id, None)
        if doc is None:
            return False
        for term in doc.terms:
            plist = self._postings[term]
            del plist[id]
            if not plist:
                del self._postings[term]
        self._total_length -= doc.length
        return True

    def add(self, id: str, text: str) -> None:
        self.remove(id)
        tokens = tokenize(text)
        terms = set()
        for t in tokens:
            self._postings.setdefault(t.term, {}).setdefault(id, []).append(t.position)
            terms.add(t.term)
        self._docs[id] = _Doc(text, len(tokens), terms)
        self._total_length += len(tokens)

    def _matches(self, clause: _Clause) -> dict[str, int]:
        """doc id -> term frequency (or phrase frequency) for one clause."""
        result: dict[str, int] = {}
        first = self._postings.get(clause.terms[0][0])
        if first is None:
            return result
        if len(clause.terms) == 1:
            return {doc_id: len(positions) for doc_id, positions in first.items()}
        others = []
        for term, offset in clause.terms[1:]:
            plist = self._postings.get(term)
            if plist is None:
                return result
            others.append((offset, plist))
        for doc_id, positions in first.items():
            if any(doc_id not in plist for _, plist in others):
                continue
            sets = [set(plist[doc_id]) for _, plist in others]
            count = 0
            for p in positions:
                if all((p + offset) in s for (offset, _), s in zip(others, sets)):
                    count += 1
            if count:
                result[doc_id] = count
        return result

    def search(self, query: str, limit: int = 10, snippets: bool = False) -> list[SearchResult]:
        if isinstance(limit, bool) or not isinstance(limit, int) or limit < 1:
            raise ValueError("limit must be an integer >= 1")
        clauses = _parse_query(query)
        positive = [c for c in clauses if c.mode != "not"]
        if not positive or not self._docs:
            return []
        n_docs = len(self._docs)
        avgdl = self._total_length / n_docs or 1
        evaluated = [(c, self._matches(c)) for c in clauses]

        excluded: set[str] = set()
        for c, tf in evaluated:
            if c.mode == "not":
                excluded.update(tf)
        musts = [tf for c, tf in evaluated if c.mode == "must"]
        scores: dict[str, float] = {}
        for c, tf in evaluated:
            if c.mode == "not" or not tf:
                continue
            n = len(tf)
            idf = math.log(1 + (n_docs - n + 0.5) / (n + 0.5))
            for doc_id, freq in tf.items():
                dl = self._docs[doc_id].length
                norm = (freq * (self.k1 + 1)) / (freq + self.k1 * (1 - self.b + (self.b * dl) / avgdl))
                scores[doc_id] = scores.get(doc_id, 0.0) + idf * norm
        hits = [
            (doc_id, score)
            for doc_id, score in scores.items()
            if doc_id not in excluded and all(doc_id in tf for tf in musts)
        ]
        hits.sort(key=lambda h: (-h[1], h[0]))
        results = [SearchResult(doc_id, score) for doc_id, score in hits[:limit]]
        if snippets:
            wanted = {term for c in positive for term, _ in c.terms}
            for r in results:
                r.snippet = _snippet(self._docs[r.id].text, wanted)
        return results

    def suggest(self, prefix: str, limit: int = 5) -> list[str]:
        p = prefix.lower()
        found = [(term, len(plist)) for term, plist in self._postings.items() if term.startswith(p)]
        found.sort(key=lambda item: (-item[1], item[0]))
        return [term for term, _ in found[: max(0, limit)]]

    def stats(self) -> Stats:
        n = len(self._docs)
        return Stats(n, len(self._postings), self._total_length / n if n else 0)

    def serialize(self) -> str:
        return json.dumps({"k1": self.k1, "b": self.b, "docs": [[i, d.text] for i, d in self._docs.items()]})


def _snippet(text: str, wanted: set[str]) -> str:
    tokens = tokenize(text)
    first = next((t for t in tokens if t.term in wanted), None)
    if first is None:
        return _escape(text[:60]) + ("…" if len(text) > 60 else "")
    start = max(0, first.start - 30)
    stop = min(len(text), first.end + 30)
    out = ["…"] if start > 0 else []
    cursor = start
    for t in tokens:
        if t.start < start or t.end > stop or t.term not in wanted:
            continue
        out.append(_escape(text[cursor : t.start]))
        out.append("<b>" + _escape(text[t.start : t.end]) + "</b>")
        cursor = t.end
    out.append(_escape(text[cursor:stop]))
    if stop < len(text):
        out.append("…")
    return "".join(out)


def create_index(k1: float = 1.2, b: float = 0.75) -> Index:
    return Index(k1, b)


def load_index(data: str) -> Index:
    parsed = json.loads(data)
    index = Index(parsed["k1"], parsed["b"])
    for doc_id, text in parsed["docs"]:
        index.add(doc_id, text)
    return index
