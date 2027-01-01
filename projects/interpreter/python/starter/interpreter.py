"""Tiny: scanner, recursive-descent parser and tree-walking interpreter.

Implement tokenize() and run(). LangError, Token and Result are provided.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Optional


class LangError(Exception):
    """A syntax, runtime or limit error. str(error) is "[line N] message"."""

    def __init__(self, kind: str, line: int, message: str, output: Optional[list[str]] = None):
        super().__init__(f"[line {line}] {message}")
        self.kind = kind
        self.line = line
        self.message = f"[line {line}] {message}"
        self.output: list[str] = output if output is not None else []


@dataclass
class Token:
    type: str
    lexeme: str
    literal: Any
    line: int


@dataclass
class Result:
    output: list[str] = field(default_factory=list)


DEFAULT_MAX_STEPS = 1_000_000
DEFAULT_MAX_DEPTH = 200


def tokenize(source: str) -> list[Token]:
    """Return the tokens of source, ending with an EOF token.

    Raise LangError("syntax", line, message) for an unexpected character, an
    invalid escape or an unterminated string.
    """
    raise NotImplementedError("TODO: tokenize")


def run(source: str, max_steps: int = DEFAULT_MAX_STEPS, max_depth: int = DEFAULT_MAX_DEPTH) -> Result:
    """Parse and execute a program and return the printed lines.

    Raise LangError with kind "syntax" (before anything runs), "runtime" or
    "limit" (more than max_steps evaluations or max_depth nested calls).
    """
    raise NotImplementedError("TODO: run")
