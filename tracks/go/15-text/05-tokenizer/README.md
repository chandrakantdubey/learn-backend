# A tokenizer and parser for filter expressions

Many APIs accept a filter as a query parameter: `?filter=status = "open" and (priority > 2 or tag in ["a","b"])`. The server has to turn that string into something it can run against records, and reject malformed input with a message the caller can act on. A regular expression cannot do this job. Regular expressions describe patterns with a fixed amount of memory, and a filter with parentheses needs unbounded memory: to accept `((((a = 1))))` the reader has to remember how many `(` are still open. In this lesson you write the standard replacement, a tokenizer that turns characters into tokens, a recursive-descent parser that turns tokens into a tree, and an evaluator that runs the tree against a record.

## Concepts

- **Tokenizing.** The first stage turns the character stream into tokens: identifiers, numbers, strings, operators, punctuation. Every token remembers where it started (offset, line, column), because errors in later stages point back at the source. Whitespace separates tokens and is dropped.
- **Why not one regex.** `\((?:[^()]|\([^()]*\))*\)` matches parentheses nested two deep. Each extra level of nesting needs another copy of the inner pattern, so a regex handles a depth chosen when it was written and no more. A finite automaton has a fixed number of states; balanced parentheses need a counter or a stack. (PCRE and Ruby add recursion to their patterns. That is a parser hidden inside a regex, with worse error messages.) One test in this lesson builds the regexes for depth 3 and 4 and shows the depth 3 one failing on depth 4.
- **Grammar.** Precedence is expressed by having one rule per level, loosest first:

  ```
  expr    = and ( "or" and )*
  and     = not ( "and" not )*
  not     = "not" not | primary
  primary = "(" expr ")"
          | IDENT OP value
          | IDENT "in" "[" [ value ( "," value )* ] "]"
  value   = STRING | NUMBER | "true" | "false" | "null"
  ```

  `a or b and c` is `a or (b and c)` because `and` is parsed one level below `or`. The `( ... )*` loops build left-associative trees: `a or b or c` is `(a or b) or c`.
- **Recursive descent.** One function per rule. Each function looks at the next token, decides what to do, and calls the functions for the rules below it. `primary` calls `expr` again after `(`, and that is the recursion that a regex lacks.
- **Error positions.** A good error says what was expected, what was found, and where. The position is the position of the offending token, so `status =` reports the end of the input, and `a = 1 b = 2` reports the `b`. Lines and columns start at 1 and count code points, not bytes or UTF-16 units.
- **Depth limit.** Input from a client must not be able to exhaust the stack. The parser refuses nesting deeper than 100 levels with an error instead of recursing 50,000 times.
- **Evaluation.** The tree is walked once per record. Evaluating is a pure function of the tree and the record, so a parsed filter can be reused for every row.

## Your task

Implement three functions and one error type.

### Language

| Element | Form |
|---|---|
| Whitespace | space, tab, `\r`, `\n`. Separates tokens, ignored otherwise. Newlines advance the line counter. |
| Identifier | `[A-Za-z_][A-Za-z0-9_]*`, optionally several joined by single dots (`user.address.city`). Only ASCII. |
| Keyword | exactly `and`, `or`, `not`, `in`, `true`, `false`, `null`, lower case. `android` and `nullable` are identifiers. |
| Number | optional `-`, then `0` or a digit run not starting with `0`, then an optional `.` with at least one digit. No exponent, no `+`, no leading zeros. |
| String | in double quotes. Escapes: `\"` `\\` `\/` `\n` `\t` `\r` `\b` `\f` and `\uXXXX` (four hex digits, either case). A high surrogate escape must be followed immediately by a low surrogate escape, and the pair is one code point. A raw newline is not allowed inside a string. |
| Operators | `=` `!=` `<` `<=` `>` `>=` |
| Punctuation | `(` `)` `[` `]` `,` |

Signatures:

```go
type FilterError struct{ Msg string; Line, Column, Offset int } // Error() = Msg + " at line L column C"
type Token struct{ Type string; Value any; Offset, Line, Column int }
type Node struct {
    Kind    string // "or", "and", "not", "cmp", "in"
    Left, Right, Operand *Node
    Field, Op string
    Value   any    // string, float64, bool or nil
    Values  []any  // for "in"; an empty list is an empty, non-nil slice
}
func Tokenize(src string) ([]Token, error)
func Parse(src string) (*Node, error)
func Evaluate(n *Node, record map[string]any) bool
```

Errors are `*FilterError`, so callers can use `errors.As`. Token values are `string` (identifier, keyword, operator, punctuation, decoded string), `float64` (number) or `nil` (eof). In `evaluate`, record values may be `string`, `bool`, `nil`, `map[string]any` and any of `int`, `int32`, `int64`, `float32`, `float64`; all of those number types compare as numbers. Any other type (a slice, for example) is equal to nothing. Use the constant `MaxDepth = 100`.

### Tokens

`tokenize` returns every token in order followed by one end token of type `eof` whose value is null (offset at the end of the input, and the line and column there). Token types and values:

| Type | Value |
|---|---|
| `ident` | the name, for example `a.b` |
| `string` | the decoded string, without quotes and with escapes resolved |
| `number` | the number (a floating-point number in Go) |
| `keyword` | the word |
| `op` | the operator text |
| `punct` | the single character |
| `eof` | null |

Each token also has `offset` (0-based index in code points), `line` and `column` (both 1-based, columns in code points) of its first character.

### Syntax tree

| Node | Fields |
|---|---|
| `or`, `and` | `left`, `right`. Left associative. |
| `not` | `operand` |
| `cmp` | `field` (the dotted name), `op` (one of the six operators), `value` (string, number, boolean or null) |
| `in` | `field`, `values` (a list of values, possibly empty) |

Parentheses leave no node behind: `((a = 1))` parses to the `cmp` node.

### Errors

Every syntax error is a `FilterError` with a `line`, `column` and `offset` and a message that ends with `at line L column C`. The position is where the offending thing starts. Tokenizer errors, with the text the message must contain:

| Problem | Message contains | Position |
|---|---|---|
| any character that starts no token (`#`, `@`, a non-ASCII letter, an emoji) | `unexpected character 'X'` | that character |
| `!` not followed by `=`, or `-` not followed by a digit | `unexpected character '!'`, `unexpected character '-'` | that character |
| string without a closing quote before the end of the line or input (including a backslash as the last character) | `unterminated string` | the opening quote |
| unknown escape such as `\q` | `invalid escape \q` | the backslash |
| `\u` without four hex digits, a lone surrogate, or a high surrogate not followed by `\uDC00` to `\uDFFF` | `invalid \u escape` | the backslash of the bad escape |
| `01`, `1.`, `1.2.3`, `12abc` | `invalid number` | the first character of the number |
| `a..b`, `a.`, `a.1` | `invalid identifier` | the first character of the identifier |

Parser errors read `expected <what>, found <token>`. The found token is `end of input` at the end, `identifier b`, `number 2`, `string "x"` for those kinds, and the quoted text (`')'`, `'and'`) for the rest. The position is the found token. Tests check that the message contains `expected` (or `end of input` when the input ended early) and check line and column exactly. Cases:

- an empty or whitespace-only expression: `end of input`, at the end
- a comparison missing its value, a missing `)`, a missing `]`: `end of input`
- anything left over after a complete expression (`a = 1 b = 2`, `a = 1)`): the first leftover token
- a value that is an identifier (`a = b`), a non-list after `in` (`a in 1`), a trailing comma (`[1,]`), a missing comma (`[1 2]`)
- an operator missing (`a 1`), `==`, `a = = 1`, `and a = 1`, `()`
- nesting deeper than 100 levels of `(` and `not` combined: `nesting too deep`, at the `(` or `not` that would be level 101 (100 levels are fine)

A tokenizer error inside `parse` is reported as is.

### Evaluation

`evaluate(tree, record)` returns a boolean. A field name is looked up in the record; a dotted name descends through nested records (objects, dicts or maps). A missing field, a path through something that is not a record (a string, a number, an array), or an explicit null all count as null. Rules:

- `=` is true when both sides have the same kind and the same value. The kinds are null, boolean, number, string. `3 = 3.0` is true, `false = 0` is false, `"3" = 3` is false, and a field that is missing equals `null`.
- `!=` is the negation of `=`. A missing field is `!=` any non-null value.
- `<`, `<=`, `>`, `>=` are true only when both sides are numbers or both are strings. Strings order by code point. Everything else, including booleans, null and missing fields, is false.
- `in` is true when the field equals (by the rule for `=`) any element of the list. An empty list is never true.
- `and`, `or`, `not` are the boolean operations. Evaluating is pure: it must not modify the tree or the record.

The tests cover the tokens above, every row of both error tables, precedence and associativity, the nesting limit, a chain of 300 `or` terms, and the evaluation rules.

Tips:

- Scan the input as a list of code points (`Array.from`, `list(str)`, `[]rune`) so offsets and columns are in characters from the start.
- Track `line` and the index where the current line starts. The column is then `offset - lineStart + 1`.
- Write the tokenizer as a loop that looks at one character, decides the kind of token, and consumes exactly that token. Report a problem at the index where the token began, not where you noticed it.
- In the parser, keep an index into the token list and write `peek` and `advance` helpers. Report every error through one function that takes the offending token.
- Count depth when you enter a `(` or `not` and decrement it when you leave, and check the limit before recursing.
- Keep `evaluate` a plain `switch` on the node type.


## Run

```bash
npm run go -- check 15.05
```

Edit `exercise.go`. The check runs the tests against your file.

## Other languages

[JavaScript](../../../node/15-text/05-tokenizer/README.md), [Python](../../../python/15-text/05-tokenizer/README.md).

Background: [Text and regular expressions](../../../../curriculum/text/README.md).
