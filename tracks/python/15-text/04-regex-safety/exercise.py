from typing import NamedTuple


class PatternError(Exception):
    """Invalid pattern syntax. `position` is the index (in characters) of the offending character."""

    def __init__(self, message, position):
        super().__init__(f"{message} at position {position}")
        self.position = position


class Finding(NamedTuple):
    kind: str
    position: int
    reason: str


def analyze(pattern):
    """Return the list of risky constructs in `pattern` as Finding(kind, position, reason),
    sorted by position, then kind. Raises PatternError for invalid syntax."""
    raise NotImplementedError("implement analyze")


def validate(pattern, text, max_length=1000):
    """Check `text` against `pattern` with the re module, after the length and pattern checks.

    Returns (ok, reason) where reason is None, "too-long", "unsafe-pattern" or "no-match"."""
    raise NotImplementedError("implement validate")


def rewrites():
    """Return a dict that maps each id to a safe pattern equivalent to the dangerous
    pattern with that id (see the README for the table)."""
    raise NotImplementedError("implement rewrites")
