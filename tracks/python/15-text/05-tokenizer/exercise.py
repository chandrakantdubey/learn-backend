from dataclasses import dataclass

MAX_DEPTH = 100


class FilterError(Exception):
    """Syntax error. str(error) is f"{problem} at line {line} column {column}".

    line and column are 1-based and counted in code points; offset is the 0-based
    code point index in the source.
    """

    def __init__(self, message, line, column, offset):
        super().__init__(f"{message} at line {line} column {column}")
        self.line = line
        self.column = column
        self.offset = offset


@dataclass
class Token:
    type: str
    value: object
    offset: int
    line: int
    column: int


def tokenize(src):
    """Split `src` into a list of Token. The last token has type 'eof' and value None.

    Raises FilterError.
    """
    raise NotImplementedError("TODO: tokenize")


def parse(src):
    """Parse `src` into an AST of dicts (see the README for the shapes). Raises FilterError."""
    raise NotImplementedError("TODO: parse")


def evaluate(node, record):
    """Evaluate a parsed filter against a record (a dict). Returns a bool."""
    raise NotImplementedError("TODO: evaluate")
