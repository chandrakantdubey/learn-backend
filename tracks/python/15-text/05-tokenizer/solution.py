import re
from dataclasses import dataclass

MAX_DEPTH = 100

KEYWORDS = {"and", "or", "not", "in", "true", "false", "null"}
SIMPLE_ESCAPES = {'"': '"', "\\": "\\", "/": "/", "n": "\n", "t": "\t", "r": "\r", "b": "\b", "f": "\f"}
HEX = "0123456789abcdefABCDEF"
SEGMENT = re.compile(r"[A-Za-z_][A-Za-z0-9_]*\Z")


class FilterError(Exception):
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


def _is_digit(ch):
    return ch is not None and "0" <= ch <= "9"


def _is_ident_start(ch):
    return ch is not None and (ch == "_" or "a" <= ch <= "z" or "A" <= ch <= "Z")


def _is_ident_char(ch):
    return _is_ident_start(ch) or _is_digit(ch)


def tokenize(src):
    c = list(src)
    n = len(c)
    tokens = []
    i = 0
    line = 1
    line_start = 0

    def at(k):
        return c[k] if k < n else None

    def fail(message, pos):
        raise FilterError(message, line, pos - line_start + 1, pos)

    def unit(k):
        digits = c[k + 2:k + 6]
        if at(k) != "\\" or at(k + 1) != "u" or len(digits) != 4 or any(d not in HEX for d in digits):
            return -1
        return int("".join(digits), 16)

    while i < n:
        ch = c[i]
        if ch == "\n":
            i += 1
            line += 1
            line_start = i
            continue
        if ch in " \t\r":
            i += 1
            continue
        start = i
        column = start - line_start + 1

        def push(kind, value):
            tokens.append(Token(kind, value, start, line, column))

        if ch == '"':
            i += 1
            out = []
            while True:
                if i >= n or c[i] == "\n":
                    fail("unterminated string", start)
                d = c[i]
                if d == '"':
                    i += 1
                    break
                if d != "\\":
                    out.append(d)
                    i += 1
                    continue
                esc = at(i + 1)
                if esc is None or esc == "\n":
                    fail("unterminated string", start)
                if esc == "u":
                    hi = unit(i)
                    if hi < 0 or 0xDC00 <= hi <= 0xDFFF:
                        fail("invalid \\u escape", i)
                    if 0xD800 <= hi <= 0xDBFF:
                        lo = unit(i + 6)
                        if not 0xDC00 <= lo <= 0xDFFF:
                            fail("invalid \\u escape", i)
                        out.append(chr((hi - 0xD800) * 0x400 + (lo - 0xDC00) + 0x10000))
                        i += 12
                    else:
                        out.append(chr(hi))
                        i += 6
                    continue
                if esc not in SIMPLE_ESCAPES:
                    fail(f"invalid escape \\{esc}", i)
                out.append(SIMPLE_ESCAPES[esc])
                i += 2
            push("string", "".join(out))
        elif _is_digit(ch) or ch == "-":
            j = i
            if c[j] == "-":
                j += 1
            if not _is_digit(at(j)):
                fail("unexpected character '-'", i)
            if c[j] == "0":
                j += 1
            else:
                while _is_digit(at(j)):
                    j += 1
            is_float = False
            if at(j) == ".":
                j += 1
                if not _is_digit(at(j)):
                    fail("invalid number", i)
                while _is_digit(at(j)):
                    j += 1
                is_float = True
            if _is_ident_char(at(j)) or at(j) == ".":
                fail("invalid number", i)
            text = "".join(c[i:j])
            push("number", float(text) if is_float else int(text))
            i = j
        elif _is_ident_start(ch):
            j = i
            while _is_ident_char(at(j)) or at(j) == ".":
                j += 1
            word = "".join(c[i:j])
            if not all(SEGMENT.match(s) for s in word.split(".")):
                fail("invalid identifier", i)
            push("keyword" if word in KEYWORDS else "ident", word)
            i = j
        elif ch == "=":
            push("op", "=")
            i += 1
        elif ch == "!":
            if at(i + 1) != "=":
                fail("unexpected character '!'", i)
            push("op", "!=")
            i += 2
        elif ch in "<>":
            if at(i + 1) == "=":
                push("op", ch + "=")
                i += 2
            else:
                push("op", ch)
                i += 1
        elif ch in "()[],":
            push("punct", ch)
            i += 1
        else:
            fail(f"unexpected character '{ch}'", i)
    tokens.append(Token("eof", None, n, line, n - line_start + 1))
    return tokens


def _describe(tok):
    if tok.type == "eof":
        return "end of input"
    if tok.type == "string":
        return f"string {_quote(tok.value)}"
    if tok.type == "number":
        return f"number {tok.value}"
    if tok.type == "ident":
        return f"identifier {tok.value}"
    return f"'{tok.value}'"


def _quote(s):
    import json
    return json.dumps(s, ensure_ascii=False)


def parse(src):
    tokens = tokenize(src)
    pos = 0
    depth = 0

    def peek():
        return tokens[pos]

    def is_keyword(tok, word):
        return tok.type == "keyword" and tok.value == word

    def is_punct(tok, ch):
        return tok.type == "punct" and tok.value == ch

    def fail(tok, message):
        raise FilterError(message, tok.line, tok.column, tok.offset)

    def unexpected(tok, expected):
        fail(tok, f"expected {expected}, found {_describe(tok)}")

    def enter(tok):
        nonlocal depth
        depth += 1
        if depth > MAX_DEPTH:
            fail(tok, "nesting too deep")

    def expect_punct(ch):
        nonlocal pos
        if not is_punct(peek(), ch):
            unexpected(peek(), f"'{ch}'")
        pos += 1

    def parse_value():
        nonlocal pos
        tok = peek()
        if tok.type in ("string", "number"):
            pos += 1
            return tok.value
        for word, value in (("true", True), ("false", False), ("null", None)):
            if is_keyword(tok, word):
                pos += 1
                return value
        unexpected(tok, "a value")

    def parse_primary():
        nonlocal pos, depth
        tok = peek()
        if is_punct(tok, "("):
            enter(tok)
            pos += 1
            inner = parse_or()
            expect_punct(")")
            depth -= 1
            return inner
        if tok.type != "ident":
            unexpected(tok, "a field name or (")
        pos += 1
        nxt = peek()
        if nxt.type == "op":
            pos += 1
            return {"type": "cmp", "field": tok.value, "op": nxt.value, "value": parse_value()}
        if is_keyword(nxt, "in"):
            pos += 1
            expect_punct("[")
            values = []
            if not is_punct(peek(), "]"):
                values.append(parse_value())
                while is_punct(peek(), ","):
                    pos += 1
                    values.append(parse_value())
            expect_punct("]")
            return {"type": "in", "field": tok.value, "values": values}
        unexpected(nxt, "a comparison operator or 'in'")

    def parse_not():
        nonlocal pos, depth
        tok = peek()
        if not is_keyword(tok, "not"):
            return parse_primary()
        enter(tok)
        pos += 1
        operand = parse_not()
        depth -= 1
        return {"type": "not", "operand": operand}

    def parse_and():
        nonlocal pos
        left = parse_not()
        while is_keyword(peek(), "and"):
            pos += 1
            left = {"type": "and", "left": left, "right": parse_not()}
        return left

    def parse_or():
        nonlocal pos
        left = parse_and()
        while is_keyword(peek(), "or"):
            pos += 1
            left = {"type": "or", "left": left, "right": parse_and()}
        return left

    ast = parse_or()
    if peek().type != "eof":
        unexpected(peek(), "'and', 'or' or end of input")
    return ast


def _lookup(record, path):
    cur = record
    for seg in path.split("."):
        if not isinstance(cur, dict) or seg not in cur:
            return None
        cur = cur[seg]
    return cur


def _kind(v):
    if v is None:
        return "null"
    if isinstance(v, bool):
        return "bool"
    if isinstance(v, (int, float)):
        return "number"
    if isinstance(v, str):
        return "string"
    return "other"


def _equal(a, b):
    ka = _kind(a)
    return ka == _kind(b) and ka != "other" and a == b


def _compare(op, a, b):
    ka, kb = _kind(a), _kind(b)
    if ka != kb or ka not in ("number", "string"):
        return False
    if op == "<":
        return a < b
    if op == "<=":
        return a <= b
    if op == ">":
        return a > b
    return a >= b


def evaluate(node, record):
    kind = node["type"]
    if kind == "or":
        return evaluate(node["left"], record) or evaluate(node["right"], record)
    if kind == "and":
        return evaluate(node["left"], record) and evaluate(node["right"], record)
    if kind == "not":
        return not evaluate(node["operand"], record)
    if kind == "in":
        v = _lookup(record, node["field"])
        return any(_equal(v, x) for x in node["values"])
    if kind == "cmp":
        v = _lookup(record, node["field"])
        if node["op"] == "=":
            return _equal(v, node["value"])
        if node["op"] == "!=":
            return not _equal(v, node["value"])
        return _compare(node["op"], v, node["value"])
    raise ValueError(f"unknown node type {kind}")
