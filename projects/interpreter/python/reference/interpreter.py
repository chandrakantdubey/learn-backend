"""Tiny: scanner, recursive-descent parser and tree-walking interpreter."""

from __future__ import annotations

import json
import math
import re
import sys
from dataclasses import dataclass, field
from decimal import Decimal
from typing import Any, Callable, Optional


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


# ------------------------------------------------------------------ scanner

KEYWORDS = {
    "and": "AND", "or": "OR", "var": "VAR", "fun": "FUN", "if": "IF", "else": "ELSE",
    "while": "WHILE", "for": "FOR", "return": "RETURN", "print": "PRINT",
    "true": "TRUE", "false": "FALSE", "nil": "NIL",
}
SINGLE = {
    "(": "LEFT_PAREN", ")": "RIGHT_PAREN", "{": "LEFT_BRACE", "}": "RIGHT_BRACE",
    "[": "LEFT_BRACKET", "]": "RIGHT_BRACKET", ",": "COMMA", ";": "SEMICOLON",
    "+": "PLUS", "-": "MINUS", "*": "STAR", "%": "PERCENT",
}
PAIRS = {
    "!": ("BANG", "BANG_EQUAL"), "=": ("EQUAL", "EQUAL_EQUAL"),
    "<": ("LESS", "LESS_EQUAL"), ">": ("GREATER", "GREATER_EQUAL"),
}
ESCAPES = {"n": "\n", "t": "\t", '"': '"', "\\": "\\"}


def _is_digit(c: str) -> bool:
    return "0" <= c <= "9"


def _is_alpha(c: str) -> bool:
    return ("a" <= c <= "z") or ("A" <= c <= "Z") or c == "_"


def tokenize(source: str) -> list[Token]:
    tokens: list[Token] = []
    n = len(source)
    i = 0
    line = 1

    def at(k: int) -> str:
        return source[k] if k < n else ""

    while i < n:
        c = source[i]
        if c == "\n":
            line += 1
            i += 1
        elif c in " \t\r":
            i += 1
        elif c == "/" and at(i + 1) == "/":
            while i < n and source[i] != "\n":
                i += 1
        elif c == "/":
            tokens.append(Token("SLASH", "/", None, line))
            i += 1
        elif c in SINGLE:
            tokens.append(Token(SINGLE[c], c, None, line))
            i += 1
        elif c in PAIRS:
            if at(i + 1) == "=":
                tokens.append(Token(PAIRS[c][1], c + "=", None, line))
                i += 2
            else:
                tokens.append(Token(PAIRS[c][0], c, None, line))
                i += 1
        elif c == '"':
            start_line = line
            value: list[str] = []
            j = i + 1
            while True:
                if j >= n:
                    raise LangError("syntax", start_line, "Unterminated string")
                d = source[j]
                if d == '"':
                    break
                if d == "\n":
                    line += 1
                if d == "\\":
                    e = at(j + 1)
                    if e not in ESCAPES or e == "":
                        raise LangError("syntax", line, f"Invalid escape sequence \\{e}")
                    value.append(ESCAPES[e])
                    j += 2
                    continue
                value.append(d)
                j += 1
            tokens.append(Token("STRING", source[i:j + 1], "".join(value), start_line))
            i = j + 1
        elif _is_digit(c):
            j = i
            while _is_digit(at(j)) and at(j) != "":
                j += 1
            if at(j) == "." and at(j + 1) != "" and _is_digit(at(j + 1)):
                j += 1
                while at(j) != "" and _is_digit(at(j)):
                    j += 1
            tokens.append(Token("NUMBER", source[i:j], float(source[i:j]), line))
            i = j
        elif _is_alpha(c):
            j = i
            while j < n and (_is_alpha(source[j]) or _is_digit(source[j])):
                j += 1
            word = source[i:j]
            tokens.append(Token(KEYWORDS.get(word, "IDENTIFIER"), word, None, line))
            i = j
        else:
            raise LangError("syntax", line, f"Unexpected character '{c}'")
    tokens.append(Token("EOF", "", None, line))
    return tokens


# ------------------------------------------------------------------ AST


class Node:
    __slots__ = ()


@dataclass(slots=True)
class Literal(Node):
    value: Any
    line: int = 0


@dataclass(slots=True)
class ListExpr(Node):
    items: list[Node]
    line: int = 0


@dataclass(slots=True)
class Variable(Node):
    name: str
    line: int


@dataclass(slots=True)
class Assign(Node):
    name: str
    value: Node
    line: int


@dataclass(slots=True)
class Unary(Node):
    op: str
    operand: Node
    line: int


@dataclass(slots=True)
class Logical(Node):
    op: str
    left: Node
    right: Node
    line: int


@dataclass(slots=True)
class Binary(Node):
    op: str
    left: Node
    right: Node
    line: int


@dataclass(slots=True)
class Call(Node):
    callee: Node
    args: list[Node]
    line: int


@dataclass(slots=True)
class Index(Node):
    target: Node
    index: Node
    line: int


@dataclass(slots=True)
class SetIndex(Node):
    target: Node
    index: Node
    value: Node
    line: int


@dataclass(slots=True)
class ExprStmt(Node):
    expr: Node
    line: int


@dataclass(slots=True)
class Print(Node):
    value: Node
    line: int


@dataclass(slots=True)
class Var(Node):
    name: str
    init: Optional[Node]
    line: int


@dataclass(slots=True)
class Fun(Node):
    name: str
    params: list[str]
    body: list[Node]
    line: int


@dataclass(slots=True)
class Block(Node):
    body: list[Node]
    line: int = 0


@dataclass(slots=True)
class If(Node):
    cond: Node
    then: Node
    otherwise: Optional[Node]
    line: int


@dataclass(slots=True)
class While(Node):
    cond: Node
    body: Node
    line: int


@dataclass(slots=True)
class Return(Node):
    value: Optional[Node]
    line: int


# ------------------------------------------------------------------ parser


class _Parser:
    def __init__(self, tokens: list[Token]):
        self.tokens = tokens
        self.current = 0
        self.function_depth = 0

    def peek(self) -> Token:
        return self.tokens[self.current]

    def previous(self) -> Token:
        return self.tokens[self.current - 1]

    def check(self, type_: str) -> bool:
        return self.peek().type == type_

    def advance(self) -> Token:
        token = self.tokens[self.current]
        self.current += 1
        return token

    def match(self, *types: str) -> bool:
        if self.peek().type in types:
            self.advance()
            return True
        return False

    def fail(self, token: Token, message: str) -> LangError:
        where = "end of input" if token.type == "EOF" else f"'{token.lexeme}'"
        return LangError("syntax", token.line, f"{message} at {where}")

    def consume(self, type_: str, message: str) -> Token:
        if self.check(type_):
            return self.advance()
        raise self.fail(self.peek(), message)

    def program(self) -> list[Node]:
        statements: list[Node] = []
        while not self.check("EOF"):
            statements.append(self.declaration())
        return statements

    def declaration(self) -> Node:
        if self.match("VAR"):
            return self.var_decl()
        if self.match("FUN"):
            return self.fun_decl()
        return self.statement()

    def var_decl(self) -> Var:
        name = self.consume("IDENTIFIER", "Expected variable name")
        init = self.expression() if self.match("EQUAL") else None
        self.consume("SEMICOLON", "Expected ';' after variable declaration")
        return Var(name.lexeme, init, name.line)

    def fun_decl(self) -> Fun:
        name = self.consume("IDENTIFIER", "Expected function name")
        self.consume("LEFT_PAREN", "Expected '(' after function name")
        params: list[str] = []
        if not self.check("RIGHT_PAREN"):
            params.append(self.consume("IDENTIFIER", "Expected parameter name").lexeme)
            while self.match("COMMA"):
                params.append(self.consume("IDENTIFIER", "Expected parameter name").lexeme)
        self.consume("RIGHT_PAREN", "Expected ')' after parameters")
        self.consume("LEFT_BRACE", "Expected '{' before function body")
        self.function_depth += 1
        body = self.block()
        self.function_depth -= 1
        return Fun(name.lexeme, params, body, name.line)

    def block(self) -> list[Node]:
        body: list[Node] = []
        while not self.check("RIGHT_BRACE") and not self.check("EOF"):
            body.append(self.declaration())
        self.consume("RIGHT_BRACE", "Expected '}' after block")
        return body

    def statement(self) -> Node:
        if self.match("PRINT"):
            line = self.previous().line
            value = self.expression()
            self.consume("SEMICOLON", "Expected ';' after value")
            return Print(value, line)
        if self.match("LEFT_BRACE"):
            return Block(self.block())
        if self.match("IF"):
            line = self.previous().line
            self.consume("LEFT_PAREN", "Expected '(' after 'if'")
            cond = self.expression()
            self.consume("RIGHT_PAREN", "Expected ')' after condition")
            then = self.statement()
            otherwise = self.statement() if self.match("ELSE") else None
            return If(cond, then, otherwise, line)
        if self.match("WHILE"):
            line = self.previous().line
            self.consume("LEFT_PAREN", "Expected '(' after 'while'")
            cond = self.expression()
            self.consume("RIGHT_PAREN", "Expected ')' after condition")
            return While(cond, self.statement(), line)
        if self.match("FOR"):
            return self.for_statement()
        if self.match("RETURN"):
            keyword = self.previous()
            if self.function_depth == 0:
                raise self.fail(keyword, "Can't return from top-level code")
            value = None if self.check("SEMICOLON") else self.expression()
            self.consume("SEMICOLON", "Expected ';' after return value")
            return Return(value, keyword.line)
        expr = self.expression()
        self.consume("SEMICOLON", "Expected ';' after expression")
        return ExprStmt(expr, self.previous().line)

    def for_statement(self) -> Node:
        line = self.previous().line
        self.consume("LEFT_PAREN", "Expected '(' after 'for'")
        init: Optional[Node]
        if self.match("SEMICOLON"):
            init = None
        elif self.match("VAR"):
            init = self.var_decl()
        else:
            expr = self.expression()
            self.consume("SEMICOLON", "Expected ';' after loop initializer")
            init = ExprStmt(expr, line)
        cond = Literal(True) if self.check("SEMICOLON") else self.expression()
        self.consume("SEMICOLON", "Expected ';' after loop condition")
        step = None if self.check("RIGHT_PAREN") else self.expression()
        self.consume("RIGHT_PAREN", "Expected ')' after for clauses")
        body = self.statement()
        if step is not None:
            body = Block([body, ExprStmt(step, line)])
        loop: Node = While(cond, body, line)
        if init is not None:
            loop = Block([init, loop])
        return loop

    def expression(self) -> Node:
        return self.assignment()

    def assignment(self) -> Node:
        expr = self.binary(0)
        if self.match("EQUAL"):
            equals = self.previous()
            value = self.assignment()
            if isinstance(expr, Variable):
                return Assign(expr.name, value, equals.line)
            if isinstance(expr, Index):
                return SetIndex(expr.target, expr.index, value, equals.line)
            raise self.fail(equals, "Invalid assignment target")
        return expr

    LEVELS = [
        ("OR",),
        ("AND",),
        ("EQUAL_EQUAL", "BANG_EQUAL"),
        ("GREATER", "GREATER_EQUAL", "LESS", "LESS_EQUAL"),
        ("PLUS", "MINUS"),
        ("STAR", "SLASH", "PERCENT"),
    ]

    def binary(self, level: int) -> Node:
        if level == len(self.LEVELS):
            return self.unary()
        left = self.binary(level + 1)
        while self.match(*self.LEVELS[level]):
            op = self.previous()
            right = self.binary(level + 1)
            cls = Logical if op.type in ("AND", "OR") else Binary
            left = cls(op.type, left, right, op.line)
        return left

    def unary(self) -> Node:
        if self.match("BANG", "MINUS"):
            op = self.previous()
            return Unary(op.type, self.unary(), op.line)
        return self.call()

    def call(self) -> Node:
        expr = self.primary()
        while True:
            if self.match("LEFT_PAREN"):
                paren = self.previous()
                args: list[Node] = []
                if not self.check("RIGHT_PAREN"):
                    args.append(self.expression())
                    while self.match("COMMA"):
                        args.append(self.expression())
                self.consume("RIGHT_PAREN", "Expected ')' after arguments")
                expr = Call(expr, args, paren.line)
            elif self.match("LEFT_BRACKET"):
                bracket = self.previous()
                index = self.expression()
                self.consume("RIGHT_BRACKET", "Expected ']' after index")
                expr = Index(expr, index, bracket.line)
            else:
                return expr

    def primary(self) -> Node:
        if self.match("NUMBER", "STRING"):
            return Literal(self.previous().literal)
        if self.match("TRUE"):
            return Literal(True)
        if self.match("FALSE"):
            return Literal(False)
        if self.match("NIL"):
            return Literal(None)
        if self.match("IDENTIFIER"):
            return Variable(self.previous().lexeme, self.previous().line)
        if self.match("LEFT_PAREN"):
            expr = self.expression()
            self.consume("RIGHT_PAREN", "Expected ')' after expression")
            return expr
        if self.match("LEFT_BRACKET"):
            items: list[Node] = []
            if not self.check("RIGHT_BRACKET"):
                items.append(self.expression())
                while self.match("COMMA"):
                    items.append(self.expression())
            self.consume("RIGHT_BRACKET", "Expected ']' after list items")
            return ListExpr(items)
        raise self.fail(self.peek(), "Expected expression")


# ------------------------------------------------------------------ values


class Environment:
    __slots__ = ("vars", "parent")

    def __init__(self, parent: Optional["Environment"] = None):
        self.vars: dict[str, Any] = {}
        self.parent = parent

    def lookup(self, name: str) -> Optional["Environment"]:
        env: Optional[Environment] = self
        while env is not None:
            if name in env.vars:
                return env
            env = env.parent
        return None


class _ReturnSignal(Exception):
    def __init__(self, value: Any):
        self.value = value


class LangFunction:
    def __init__(self, decl: Fun, closure: Environment):
        self.decl = decl
        self.closure = closure


class Native:
    def __init__(self, name: str, arity: int, fn: Callable[[int, list[Any]], Any]):
        self.name = name
        self.arity = arity
        self.fn = fn


def type_of(v: Any) -> str:
    if v is None:
        return "nil"
    if isinstance(v, bool):
        return "bool"
    if isinstance(v, float):
        return "number"
    if isinstance(v, str):
        return "string"
    if isinstance(v, list):
        return "list"
    return "function"


def format_number(x: float) -> str:
    """Format a number the way JavaScript's Number#toString does."""
    if x != x:
        return "NaN"
    if x == 0:
        return "0"
    if math.isinf(x):
        return "Infinity" if x > 0 else "-Infinity"
    sign = "-" if x < 0 else ""
    _, digits, exp = Decimal(repr(abs(x))).as_tuple()
    ds = "".join(map(str, digits)).rstrip("0")
    exp += len(digits) - len(ds)
    k = len(ds)
    n = k + exp  # value = 0.ds * 10**n
    if k <= n <= 21:
        body = ds + "0" * (n - k)
    elif 0 < n <= 21:
        body = ds[:n] + "." + ds[n:]
    elif -6 < n <= 0:
        body = "0." + "0" * (-n) + ds
    else:
        e = n - 1
        mant = ds if k == 1 else ds[0] + "." + ds[1:]
        body = f"{mant}e{'+' if e >= 0 else '-'}{abs(e)}"
    return sign + body


def stringify(value: Any, nested: bool = False) -> str:
    if value is None:
        return "nil"
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, str):
        return json.dumps(value, ensure_ascii=False) if nested else value
    if isinstance(value, float):
        return format_number(value)
    if isinstance(value, list):
        return "[" + ", ".join(stringify(v, True) for v in value) + "]"
    if isinstance(value, LangFunction):
        return f"<fn {value.decl.name}>"
    return f"<native fn {value.name}>"


_NUMBER_TEXT = re.compile(r"[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?\Z")


def _is_number(v: Any) -> bool:
    return isinstance(v, float)


def _truthy(v: Any) -> bool:
    return v is not None and v is not False


def _equal(a: Any, b: Any) -> bool:
    if a is None or isinstance(a, (float, str, bool)):
        return type(a) is type(b) and a == b
    return a is b


DEFAULT_MAX_STEPS = 1_000_000
DEFAULT_MAX_DEPTH = 200

_FRAMES_PER_CALL = 25


def run(source: str, max_steps: int = DEFAULT_MAX_STEPS, max_depth: int = DEFAULT_MAX_DEPTH) -> Result:
    """Parse and execute a program. Raises LangError (kind syntax, runtime or limit)."""
    program = _Parser(tokenize(source)).program()
    interp = _Interpreter(max_steps, max_depth)
    old_limit = sys.getrecursionlimit()
    wanted = max_depth * _FRAMES_PER_CALL + 1000
    if wanted > old_limit:
        sys.setrecursionlimit(wanted)
    try:
        try:
            interp.execute_block(program, interp.globals)
        except RecursionError:
            raise LangError("limit", 0, "Call depth exceeded", interp.output) from None
    finally:
        sys.setrecursionlimit(old_limit)
    return Result(interp.output)


class _Interpreter:
    def __init__(self, max_steps: int, max_depth: int):
        self.max_steps = max_steps
        self.max_depth = max_depth
        self.steps = 0
        self.depth = 0
        self.output: list[str] = []
        self.globals = Environment()
        self._define_builtins()

    def runtime(self, line: int, message: str) -> LangError:
        return LangError("runtime", line, message, self.output)

    def tick(self, line: int) -> None:
        self.steps += 1
        if self.steps > self.max_steps:
            raise LangError("limit", line, "Step limit exceeded", self.output)

    def _define_builtins(self) -> None:
        def define(name: str, arity: int, fn: Callable[[int, list[Any]], Any]) -> None:
            self.globals.vars[name] = Native(name, arity, fn)

        def _len(line: int, args: list[Any]) -> Any:
            x = args[0]
            if isinstance(x, (str, list)):
                return float(len(x))
            raise self.runtime(line, "len() expects a string or list")

        def _push(line: int, args: list[Any]) -> Any:
            if not isinstance(args[0], list):
                raise self.runtime(line, "push() expects a list")
            args[0].append(args[1])
            return None

        def _pop(line: int, args: list[Any]) -> Any:
            if not isinstance(args[0], list):
                raise self.runtime(line, "pop() expects a list")
            if not args[0]:
                raise self.runtime(line, "pop() from an empty list")
            return args[0].pop()

        def _num(line: int, args: list[Any]) -> Any:
            s = args[0]
            if not isinstance(s, str):
                raise self.runtime(line, "num() expects a string")
            text = s.strip()
            if not _NUMBER_TEXT.match(text):
                return None
            value = float(text)
            return value if math.isfinite(value) else None

        define("len", 1, _len)
        define("push", 2, _push)
        define("pop", 1, _pop)
        define("str", 1, lambda line, args: stringify(args[0]))
        define("num", 1, _num)
        define("type", 1, lambda line, args: type_of(args[0]))

    def call_value(self, callee: Any, args: list[Any], line: int) -> Any:
        if isinstance(callee, Native):
            if len(args) != callee.arity:
                raise self.runtime(line, f"Expected {callee.arity} arguments but got {len(args)}")
            return callee.fn(line, args)
        if not isinstance(callee, LangFunction):
            raise self.runtime(line, "Can only call functions")
        params = callee.decl.params
        if len(args) != len(params):
            raise self.runtime(line, f"Expected {len(params)} arguments but got {len(args)}")
        self.depth += 1
        if self.depth > self.max_depth:
            raise LangError("limit", line, "Call depth exceeded", self.output)
        env = Environment(callee.closure)
        for name, value in zip(params, args):
            env.vars[name] = value
        try:
            self.execute_block(callee.decl.body, env)
            return None
        except _ReturnSignal as signal:
            return signal.value
        finally:
            self.depth -= 1

    def check_index(self, line: int, target: Any, index: Any) -> int:
        if not isinstance(target, (str, list)):
            raise self.runtime(line, "Only lists and strings can be indexed")
        if not isinstance(index, float) or not index.is_integer():
            raise self.runtime(line, "Index must be an integer")
        if index < 0 or index >= len(target):
            raise self.runtime(line, f"Index {format_number(index)} out of range")
        return int(index)

    def evaluate(self, node: Node, env: Environment) -> Any:
        self.tick(node.line)
        if isinstance(node, Literal):
            return node.value
        if isinstance(node, Variable):
            scope = env.lookup(node.name)
            if scope is None:
                raise self.runtime(node.line, f"Undefined variable '{node.name}'")
            return scope.vars[node.name]
        if isinstance(node, Binary):
            return self.binary(node, env)
        if isinstance(node, Call):
            callee = self.evaluate(node.callee, env)
            args = [self.evaluate(a, env) for a in node.args]
            return self.call_value(callee, args, node.line)
        if isinstance(node, Assign):
            value = self.evaluate(node.value, env)
            scope = env.lookup(node.name)
            if scope is None:
                raise self.runtime(node.line, f"Undefined variable '{node.name}'")
            scope.vars[node.name] = value
            return value
        if isinstance(node, Logical):
            left = self.evaluate(node.left, env)
            if (_truthy(left) if node.op == "OR" else not _truthy(left)):
                return left
            return self.evaluate(node.right, env)
        if isinstance(node, Unary):
            v = self.evaluate(node.operand, env)
            if node.op == "BANG":
                return not _truthy(v)
            if not isinstance(v, float):
                raise self.runtime(node.line, "Operand must be a number")
            return -v
        if isinstance(node, ListExpr):
            return [self.evaluate(n, env) for n in node.items]
        if isinstance(node, Index):
            target = self.evaluate(node.target, env)
            index = self.evaluate(node.index, env)
            i = self.check_index(node.line, target, index)
            return target[i]
        if isinstance(node, SetIndex):
            target = self.evaluate(node.target, env)
            index = self.evaluate(node.index, env)
            if not isinstance(target, list):
                raise self.runtime(node.line, "Only lists support index assignment")
            i = self.check_index(node.line, target, index)
            value = self.evaluate(node.value, env)
            target[i] = value
            return value
        raise TypeError(f"unknown expression {type(node).__name__}")

    def binary(self, node: Binary, env: Environment) -> Any:
        a = self.evaluate(node.left, env)
        b = self.evaluate(node.right, env)
        op = node.op
        a_num = isinstance(a, float)
        both_num = a_num and isinstance(b, float)
        if op == "PLUS":
            if both_num or (isinstance(a, str) and isinstance(b, str)):
                return a + b
            raise self.runtime(node.line, "Operands must be two numbers or two strings")
        if op == "EQUAL_EQUAL":
            return _equal(a, b)
        if op == "BANG_EQUAL":
            return not _equal(a, b)
        if op in ("MINUS", "STAR", "SLASH", "PERCENT"):
            if not both_num:
                raise self.runtime(node.line, "Operands must be numbers")
            if op == "MINUS":
                return a - b
            if op == "STAR":
                return a * b
            if b == 0:
                raise self.runtime(node.line, "Division by zero")
            if op == "SLASH":
                return a / b
            try:
                return math.fmod(a, b)
            except ValueError:
                return math.nan
        if not (both_num or (isinstance(a, str) and isinstance(b, str))):
            raise self.runtime(node.line, "Operands must be two numbers or two strings")
        if op == "GREATER":
            return a > b
        if op == "GREATER_EQUAL":
            return a >= b
        if op == "LESS":
            return a < b
        return a <= b

    def execute(self, node: Node, env: Environment) -> None:
        self.tick(node.line)
        if isinstance(node, ExprStmt):
            self.evaluate(node.expr, env)
        elif isinstance(node, Print):
            self.output.append(stringify(self.evaluate(node.value, env)))
        elif isinstance(node, Var):
            env.vars[node.name] = self.evaluate(node.init, env) if node.init is not None else None
        elif isinstance(node, Fun):
            env.vars[node.name] = LangFunction(node, env)
        elif isinstance(node, Block):
            self.execute_block(node.body, Environment(env))
        elif isinstance(node, If):
            if _truthy(self.evaluate(node.cond, env)):
                self.execute(node.then, env)
            elif node.otherwise is not None:
                self.execute(node.otherwise, env)
        elif isinstance(node, While):
            while _truthy(self.evaluate(node.cond, env)):
                self.execute(node.body, env)
        elif isinstance(node, Return):
            raise _ReturnSignal(self.evaluate(node.value, env) if node.value is not None else None)
        else:
            raise TypeError(f"unknown statement {type(node).__name__}")

    def execute_block(self, statements: list[Node], env: Environment) -> None:
        for statement in statements:
            self.execute(statement, env)
