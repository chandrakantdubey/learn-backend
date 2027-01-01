# A scripting language: lexer, parser, interpreter

Design and implement a small programming language, **Tiny**: variables, arithmetic, strings, lists, control flow, first-class functions and closures. You write a scanner, a recursive-descent parser and a tree-walking interpreter, with error messages that carry line numbers and limits that make it safe to run untrusted scripts (the idea behind every plugin system and "run your code" feature).

## The language

```text
// comments run to the end of the line
var name = "Tiny";
var count;                       // nil until assigned
fun greet(who) {
  return "hello, " + who;
}
print greet(name);               // hello, Tiny

fun makeCounter() {
  var n = 0;
  fun next() { n = n + 1; return n; }
  return next;                   // closure over n
}
var c = makeCounter();
c(); print c();                  // 2

var xs = [3, 1, 2];
push(xs, 4);
xs[0] = xs[0] * 10;
for (var i = 0; i < len(xs); i = i + 1) { print xs[i]; }
```

**Values**: numbers (64-bit floats), strings, `true`/`false`, `nil`, lists, functions.

**Truthiness**: only `nil` and `false` are falsy. `0`, `""` and `[]` are truthy.

**Operators** (low to high precedence): assignment `=` (right-assoc); `or`; `and` (both short-circuit and return the deciding operand, so `nil or "x"` is `"x"`); `==` `!=`; `<` `<=` `>` `>=`; `+` `-`; `*` `/` `%`; unary `!` `-`; calls `f(x)` and indexing `xs[i]`.

- `+` adds two numbers or concatenates two strings. Any other combination is a runtime error (`1 + "a"`), convert with `str()`.
- `<`, `>` etc. work on two numbers or two strings.
- `==` compares numbers, strings, booleans and `nil` by value, and lists and functions by identity. Values of different types are never equal.
- `/` and `%` by zero are runtime errors.

**Statements**: `var`, `fun`, `print expr;`, `if (c) s else s`, `while (c) s`, `for (init; cond; step) s` (each part optional), `return expr?;`, blocks `{ ... }`, expression statements. `return` outside a function is a syntax error.

**Scope**: lexical. A block creates a scope; inner declarations shadow outer ones. Functions close over the scope in which they are defined and see later assignments to captured variables.

**Built-ins**: `len(x)` (string or list), `push(list, v)` (returns `nil`), `pop(list)` (removes and returns the last element, error if empty), `str(x)` (same text `print` shows), `num(s)` (number, or `nil` if the text is not a number), `type(x)` (`"number"`, `"string"`, `"bool"`, `"nil"`, `"list"`, `"function"`).

**Printing**: integers print without a decimal point (`3`, not `3.0`), other numbers as JavaScript prints them; strings print raw at top level but with double quotes inside lists; `nil`, `true`, `false`; lists as `[1, "a", nil]`; functions as `<fn name>`.

**Indexing**: lists and strings take integer indexes from 0; anything else, or out of range, is a runtime error. Lists support `xs[i] = v`.

*Figure: source code flows through three stages. Errors report the line where they happened, and limits on steps and call depth stop runaway scripts.*

```mermaid
flowchart LR
    SRC["source text"] --> SCAN["scanner<br>tokens with line numbers"]
    SCAN --> PARSE["parser<br>recursive descent to an AST"]
    PARSE --> EVAL["evaluator<br>environments and closures"]
    EVAL --> OUT["result + printed output"]
    LIMITS["step and depth limits"] -.-> EVAL
```

## What to build

Node.js: edit `node/starter/index.mjs` (`npm run project -- interpreter`).

1. `tokenize(source)` returns tokens `{ type, lexeme, literal, line }` ending with an `EOF` token. Types: `LEFT_PAREN RIGHT_PAREN LEFT_BRACE RIGHT_BRACE LEFT_BRACKET RIGHT_BRACKET COMMA SEMICOLON PLUS MINUS STAR SLASH PERCENT BANG BANG_EQUAL EQUAL EQUAL_EQUAL GREATER GREATER_EQUAL LESS LESS_EQUAL`, `NUMBER STRING IDENTIFIER`, and keywords `AND OR VAR FUN IF ELSE WHILE FOR RETURN PRINT TRUE FALSE NIL`. `literal` holds the number or the unescaped string (escapes: `\n \t \" \\`); strings may span lines. Throw `LangError('syntax', line, message)` for an unexpected character or an unterminated string.
2. `run(source, { maxSteps = 1_000_000, maxDepth = 200 } = {})` parses and executes the program and returns `{ output }`, the array of printed lines.
3. Errors are `LangError` (provided) with `kind` (`'syntax'`, `'runtime'` or `'limit'`), `line`, `message`, and `output` (lines printed before the failure). A syntax error must be reported **before** anything runs. Runtime errors use the line of the operator or call that failed. Exceeding `maxSteps` (count every statement and expression evaluation) or `maxDepth` (nested calls) is a `'limit'` error, so `while (true) {}` terminates.

Message wording is yours, but tests look for key words: `Undefined variable`, `Expected 2 arguments but got 1`, `Division by zero`, `Can only call functions`, `out of range`, `Operands must`.

## Tips

- Scanner: a `while` loop over characters with a `switch`; track `line`. Peek one or two characters ahead for `!=`, `==`, `<=`, `>=`, `//`.
- Parser: one method per precedence level (`or`, `and`, `equality`, `comparison`, `term`, `factor`, `unary`, `call`, `primary`). Each calls the next-higher level in a loop.
- Interpreter: a node-type `switch`. Environments are chained `Map`s; a closure holds a reference to its defining environment. Implement `return` with a thrown signal object (not an `Error` subclass instance that records a stack).
- Desugar `for` into a block containing a `while`.
- Crafting Interpreters (Nystrom) walks through this exact design: [craftinginterpreters.com](https://craftinginterpreters.com/).

## Stretch goals

Classes and `this`, a resolver pass that binds variables statically, a bytecode compiler and VM, maps, `break`/`continue`, string interpolation, a REPL with a persistent environment.
