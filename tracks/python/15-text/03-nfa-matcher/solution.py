class PatternError(Exception):
    def __init__(self, message, position):
        super().__init__(f"{message} at position {position}")
        self.position = position


QUANTIFIERS = {"*": "star", "+": "plus", "?": "quest"}


def parse(pattern):
    """Recursive descent parser. Grammar:

    alt    = concat ('|' concat)*
    concat = repeat*
    repeat = atom ('*' | '+' | '?')?
    atom   = '(' alt ')' | '.' | '^' | '$' | '\\' any | literal
    """
    chars = list(pattern)
    n = len(chars)
    pos = 0

    def peek():
        return chars[pos] if pos < n else None

    def alt():
        nonlocal pos
        branches = [concat()]
        while peek() == "|":
            pos += 1
            branches.append(concat())
        return branches[0] if len(branches) == 1 else ("alt", branches)

    def concat():
        items = []
        while pos < n and peek() not in ("|", ")"):
            items.append(repeat())
        return ("cat", items)

    def repeat():
        nonlocal pos
        node = atom()
        kind = QUANTIFIERS.get(peek())
        if kind:
            if node[0] in ("bol", "eol"):
                raise PatternError("cannot repeat an anchor", pos)
            pos += 1
            node = (kind, node)
            if peek() in QUANTIFIERS:
                raise PatternError("repeated quantifier", pos)
        return node

    def atom():
        nonlocal pos
        c = peek()
        if c in QUANTIFIERS:
            raise PatternError("nothing to repeat", pos)
        if c == "(":
            pos += 1
            inner = alt()
            if pos >= n:
                raise PatternError("missing )", n)
            pos += 1  # the ')'
            return inner
        if c == "\\":
            if pos + 1 >= n:
                raise PatternError("trailing backslash", pos)
            ch = chars[pos + 1]
            pos += 2
            return ("char", ch)
        pos += 1
        if c == ".":
            return ("any",)
        if c == "^":
            return ("bol",)
        if c == "$":
            return ("eol",)
        return ("char", c)

    ast = alt()
    if pos < n:
        raise PatternError("unmatched )", pos)
    return ast


def build(ast):
    """Compile the AST into NFA states.

    Each node is built with the index of the state that follows it, so the
    fragments are wired together back to front. State 0 accepts. A state is a
    list [op, arg, out, out2].
    """
    states = [["match", None, -1, -1]]

    def add(op, arg=None, out=-1, out2=-1):
        states.append([op, arg, out, out2])
        return len(states) - 1

    def go(node, nxt):
        kind = node[0]
        if kind == "char":
            return add("char", node[1], nxt)
        if kind in ("any", "bol", "eol"):
            return add(kind, None, nxt)
        if kind == "cat":
            for item in reversed(node[1]):
                nxt = go(item, nxt)
            return nxt
        if kind == "alt":
            starts = [go(b, nxt) for b in node[1]]
            s = starts[-1]
            for start in reversed(starts[:-1]):
                s = add("split", None, start, s)
            return s
        if kind == "star":
            split = add("split", None, -1, nxt)
            states[split][2] = go(node[1], split)
            return split
        if kind == "plus":
            split = add("split", None, -1, nxt)
            start = go(node[1], split)
            states[split][2] = start
            return start
        if kind == "quest":
            body = go(node[1], nxt)
            return add("split", None, body, nxt)
        raise ValueError(kind)

    return states, go(ast, 0)


class Matcher:
    def __init__(self, states, start):
        self._states = states
        self._start = start

    def _follow(self, seen, index, pos, length):
        """Add `index` and everything reachable without consuming a character."""
        stack = [index]
        while stack:
            i = stack.pop()
            if i in seen:
                continue
            seen.add(i)
            op, _, out, out2 = self._states[i]
            if op == "split":
                stack.append(out)
                stack.append(out2)
            elif op == "bol" and pos == 0:
                stack.append(out)
            elif op == "eol" and pos == length:
                stack.append(out)

    def search(self, text):
        n = len(text)
        current = set()
        for pos in range(n + 1):
            self._follow(current, self._start, pos, n)  # a match may begin anywhere
            if 0 in current:
                return True
            if pos == n:
                return False
            c = text[pos]
            nxt = set()
            for i in current:
                op, arg, out, _ = self._states[i]
                if (op == "char" and arg == c) or (op == "any" and c != "\n"):
                    self._follow(nxt, out, pos + 1, n)
            current = nxt
        return False


def compile_pattern(pattern):
    states, start = build(parse(pattern))
    return Matcher(states, start)
