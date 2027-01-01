import re
from typing import NamedTuple


class PatternError(Exception):
    def __init__(self, message, position):
        super().__init__(f"{message} at position {position}")
        self.position = position


class Finding(NamedTuple):
    kind: str
    position: int
    reason: str


# ---- character sets ------------------------------------------------------
# A set is a frozenset of code points drawn from a finite universe: U+0000 to
# U+00FF plus every code point that appears in the pattern. Two sets overlap
# when they share a member of that universe.


def is_digit(c):
    return 48 <= c <= 57


def is_word(c):
    return is_digit(c) or 65 <= c <= 90 or 97 <= c <= 122 or c == 95


def is_space(c):
    return c == 32 or 9 <= c <= 13


CLASS_ESCAPES = {
    "d": is_digit, "D": lambda c: not is_digit(c),
    "w": is_word, "W": lambda c: not is_word(c),
    "s": is_space, "S": lambda c: not is_space(c),
}

QUANTIFIER = re.compile(r"\{(\d+)(,(\d*))?\}")


# ---- parser ----------------------------------------------------------------
# Nodes are tuples:
#   ("set", frozenset)  ("empty",)  ("group", [seq, ...])
#   ("seq", [node, ...])  ("repeat", node, min, unbounded, position)


def parse(pattern):
    chars = list(pattern)
    n = len(chars)
    universe = sorted(set(range(256)) | {ord(c) for c in chars})
    i = 0

    def set_of(pred):
        return ("set", frozenset(c for c in universe if pred(c)))

    def peek_quantifier():
        """Read a quantifier at i without consuming it: (min, unbounded, length) or None."""
        c = chars[i]
        if c == "*":
            return 0, True, 1
        if c == "+":
            return 1, True, 1
        if c == "?":
            return 0, False, 1
        if c == "{":
            m = QUANTIFIER.match("".join(chars[i:i + 24]))
            if not m:
                return None
            low = int(m.group(1))
            unbounded = m.group(2) is not None and m.group(3) == ""
            if m.group(3) and int(m.group(3)) < low:
                raise PatternError("invalid repeat count", i)
            return low, unbounded, len(m.group(0))
        return None

    def parse_alt():
        alts = [parse_seq()]
        while i < n and chars[i] == "|":
            advance(1)
            alts.append(parse_seq())
        return ("group", alts)

    def advance(k):
        nonlocal i
        i += k

    def parse_seq():
        items = []
        while i < n and chars[i] not in "|)":
            if peek_quantifier():
                raise PatternError("nothing to repeat", i)
            anchor = chars[i] in "^$"
            atom = parse_atom()
            q = None if anchor else (peek_quantifier() if i < n else None)
            if q:
                low, unbounded, length = q
                items.append(("repeat", atom, low, unbounded, i))
                advance(length)
            else:
                items.append(atom)
        return ("seq", items)

    def parse_atom():
        c = chars[i]
        if c == "(":
            advance(1)
            if i < n and chars[i] == "?":
                if i + 1 >= n or chars[i + 1] != ":":
                    raise PatternError("unsupported group", i)
                advance(2)
            group = parse_alt()
            if i >= n:
                raise PatternError("missing )", n)
            advance(1)
            return group
        if c == "[":
            return parse_class()
        if c == ".":
            advance(1)
            return set_of(lambda x: x != 10)
        if c in "^$":
            advance(1)
            return ("empty",)
        if c == "\\":
            if i + 1 >= n:
                raise PatternError("trailing backslash", i)
            e = chars[i + 1]
            advance(2)
            if e in CLASS_ESCAPES:
                return set_of(CLASS_ESCAPES[e])
            cp = ord(e)
            return set_of(lambda x: x == cp)
        advance(1)
        cp = ord(c)
        return set_of(lambda x: x == cp)

    def class_item():
        """One member of a class: ("pred", f) for \\d and friends, ("cp", n) for a character."""
        c = chars[i]
        if c == "\\":
            if i + 1 >= n:
                raise PatternError("trailing backslash", i)
            e = chars[i + 1]
            advance(2)
            if e in CLASS_ESCAPES:
                return "pred", CLASS_ESCAPES[e]
            return "cp", ord(e)
        advance(1)
        return "cp", ord(c)

    def parse_class():
        start = i
        advance(1)
        negate = i < n and chars[i] == "^"
        if negate:
            advance(1)
        preds = []
        while True:
            if i >= n:
                raise PatternError("unterminated class", start)
            if chars[i] == "]":
                advance(1)
                break
            began = i
            kind, lo = class_item()
            if kind == "pred":
                preds.append(lo)
                continue
            if i + 1 < n and chars[i] == "-" and chars[i + 1] != "]":
                advance(1)
                hi_kind, hi = class_item()
                if hi_kind == "pred":
                    preds.extend([lambda x, lo=lo: x == lo, lambda x: x == 45, hi])
                else:
                    if hi < lo:
                        raise PatternError("invalid range", began)
                    preds.append(lambda x, lo=lo, hi=hi: lo <= x <= hi)
            else:
                preds.append(lambda x, lo=lo: x == lo)
        in_class = lambda x: any(p(x) for p in preds)
        return set_of((lambda x: not in_class(x)) if negate else in_class)

    tree = parse_alt()
    if i < n:
        raise PatternError("unmatched )", i)
    return tree


# ---- analysis ----------------------------------------------------------------


def children(node):
    kind = node[0]
    if kind == "group" or kind == "seq":
        return node[1]
    if kind == "repeat":
        return [node[1]]
    return []


def nullable(node):
    kind = node[0]
    if kind == "set":
        return False
    if kind == "empty":
        return True
    if kind == "group":
        return any(nullable(a) for a in node[1])
    if kind == "seq":
        return all(nullable(x) for x in node[1])
    return node[2] == 0 or nullable(node[1])


def first(node):
    kind = node[0]
    if kind == "set":
        return node[1]
    if kind == "empty":
        return frozenset()
    if kind == "group":
        return frozenset().union(*(first(a) for a in node[1]))
    if kind == "seq":
        out = set()
        for item in node[1]:
            out |= first(item)
            if not nullable(item):
                break
        return frozenset(out)
    return first(node[1])


def last(node):
    kind = node[0]
    if kind == "set":
        return node[1]
    if kind == "empty":
        return frozenset()
    if kind == "group":
        return frozenset().union(*(last(a) for a in node[1]))
    if kind == "seq":
        out = set()
        for item in reversed(node[1]):
            out |= last(item)
            if not nullable(item):
                break
        return frozenset(out)
    return last(node[1])


def contains_unbounded(node):
    if node[0] == "repeat" and node[3]:
        return True
    return any(contains_unbounded(c) for c in children(node))


def has_overlapping_alternatives(node):
    if node[0] == "group" and len(node[1]) > 1:
        firsts = [first(a) for a in node[1]]
        for a in range(len(firsts)):
            for b in range(a + 1, len(firsts)):
                if firsts[a] & firsts[b]:
                    return True
    return any(has_overlapping_alternatives(c) for c in children(node))


def analyze(pattern):
    findings = []

    def walk(node):
        if node[0] == "repeat" and node[3]:
            body = node[1]
            if contains_unbounded(body) and first(body) & last(body):
                findings.append(Finding(
                    "nested-quantifier", node[4],
                    "an unbounded repeat wraps a body that contains another unbounded repeat, "
                    "and the body can end with a character it can also start with, so one run "
                    "of text can be split between the iterations in exponentially many ways"))
            if has_overlapping_alternatives(body):
                findings.append(Finding(
                    "overlapping-alternation", node[4],
                    "an unbounded repeat wraps an alternation whose branches can start with "
                    "the same character, so the engine may try each branch for every repetition"))
        if node[0] == "seq":
            items = node[1]
            for k in range(1, len(items)):
                a, b = items[k - 1], items[k]
                if (a[0] == "repeat" and a[3] and b[0] == "repeat" and b[3]
                        and last(a) & first(b)):
                    findings.append(Finding(
                        "adjacent-overlap", b[4],
                        "two unbounded repeats follow each other and can match the same "
                        "characters, so the text can be divided between them in many ways "
                        "(polynomial time)"))
        for child in children(node):
            walk(child)

    walk(parse(pattern))
    return sorted(findings, key=lambda f: (f.position, f.kind))


# ---- validation ----------------------------------------------------------------


def validate(pattern, text, max_length=1000):
    if isinstance(max_length, bool) or not isinstance(max_length, int) or max_length < 1:
        raise ValueError("max_length must be a positive integer")
    if len(text) > max_length:
        return False, "too-long"
    if analyze(pattern):
        return False, "unsafe-pattern"
    if re.search(pattern, text, re.ASCII):
        return True, None
    return False, "no-match"


# ---- rewrites --------------------------------------------------------------------


def rewrites():
    return {
        "nested-plus": r"^a+$",
        "alternation": r"^a+$",
        "words": r"^(?:\w+\s)*\w*$",
        "double-x": r"^x{2,}y$",
        "padded-words": r"^\s*\w[\w\s]*$",
        "comma-lists": r"^(?:.*,)?$",
    }
