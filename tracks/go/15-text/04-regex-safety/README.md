# Regular expression safety

A regular expression engine that backtracks can take exponential time on a crafted input. `^(a+)+$` on `aaaaaaaaaaaaaaaaaaaaaaaaaaaa!` makes the engine try every way to split the run of `a` characters between the two `+` operators before it gives up, and each extra `a` doubles the work. One such pattern on a request path, or one user-supplied pattern, lets a single request keep a CPU busy for minutes (ReDoS). Lesson 15.03 showed the cure, an automaton that is linear by construction. This lesson is about the defenses you use when you have to live with the engine your language ships: find dangerous patterns before they run, cap the input before matching, and rewrite a dangerous pattern into an equivalent safe one.

## Concepts

- **Where the blow-up comes from.** A backtracking engine takes the first choice and returns to the last choice point when the rest of the pattern fails. If the same text can be divided between parts of the pattern in many ways, and the overall match fails, the engine tries all of them. The handbook chapter [Catastrophic backtracking](../../../../curriculum/text/07-catastrophic-backtracking.md) walks through this in detail.
- **Three shapes to look for.**
  1. *Nested quantifier*: an unbounded repeat around a body that itself contains an unbounded repeat, where one iteration of the body can end with a character the next one can start with. `(a+)+`, `(\w+\s?)*`, `(.*,)*`. Exponential.
  2. *Overlapping alternation*: an unbounded repeat around an alternation whose branches can start with the same character. `(a|a)*`, `(a|aa)+`, `(x|\w)*`. Exponential.
  3. *Adjacent overlap*: two unbounded repeats in a row that can match the same character. `.*.*`, `\d+\d+`, `x+x+y`. Polynomial (quadratic for two, cubic for three), which is still enough to hurt on a long input.
- **First and last sets.** To decide "can start with the same character" you need, for every part of the pattern, the set of characters it can start with (*first*), the set it can end with (*last*), and whether it can match the empty string (*nullable*). `first` of a sequence is the `first` of its first item, plus the next item's if that one is nullable, and so on. `last` is the mirror image. Character classes are compared by the characters they contain, so `[a-c]*[c-e]*` overlaps on `c` and `\w*\W*` does not overlap at all.
- **A lint, not a proof.** The checker is a heuristic with a small, exact specification. It can flag a pattern that happens to be fast on real inputs, and it rejects syntax outside the supported set instead of analyzing it. Use it together with a length limit, not instead of one.
- **Length limit first.** The cheapest defense is to refuse long input before looking at it. A blow-up that is exponential in the input length is harmless at 20 characters and fatal at 40, so a cap turns "never finishes" into "slow at worst". Check the length before anything else, including before parsing the pattern.
- **Rewriting.** Most dangerous patterns are ambiguous: the same string can be matched in several ways. Make each part of the string belong to exactly one part of the pattern (by separating alternatives with a delimiter, by merging overlapping repeats into one, or by replacing repeated groups with one character class) and the ambiguity, and the blow-up, goes away.

## Your task

Supported pattern syntax (the same small core as lesson 15.03, plus classes and counted repeats):

| Syntax | Meaning |
|---|---|
| `c` | the character `c` |
| `.` | any character except newline |
| `\d` `\w` `\s` and `\D` `\W` `\S` | digits `0-9`; word characters `[A-Za-z0-9_]`; whitespace (space, tab, newline, `\v`, form feed, carriage return, that is code points 9 to 13 and 32); and their complements |
| `\c` | any other escaped character `c` is that character literally |
| `[...]`, `[^...]` | a class: characters, ranges `a-z`, and `\d \w \s \D \W \S` and escaped characters inside. `-` is literal at the start or end of the class. A `-` between a single character and a class escape (`[a-\d]`) is literal. |
| `*` `+` `?` | zero or more, one or more, zero or one |
| `{n}` `{n,}` `{n,m}` | counted repeat. `{n,}` is unbounded, the others are bounded. Text in braces that is not one of these forms (`{`, `a{x`, `a{,3}`) is a literal. `{n,m}` with `m < n` is an error at the opening brace. |
| `(...)`, `(?:...)` | group, with or without capture; alternation `\|` inside. Other `(?` forms are errors. |
| `^` `$` | anchors. They match the empty string and cannot be quantified. |

`*`, `+` and `{n,}` (including `{0,}`) are the unbounded repeats. `?`, `{n}` and `{n,m}` are bounded: they are never the outer repeat of a finding, and they do not count as an inner unbounded repeat.

```go
type PatternError struct {
	Msg string
	Pos int // index in runes of the offending character
}
func (e *PatternError) Error() string // "<Msg> at position <Pos>"

type Finding struct{ Kind string; Position int; Reason string }
func Analyze(pattern string) ([]Finding, error)

type Result struct{ OK bool; Reason string }
func Validate(pattern, text string, maxLength int) (Result, error)

func Rewrites() map[string]string
```

### `analyze`

Parse the pattern and return the list of findings, each `kind`, `position` and a `reason` (a sentence of your own, longer than 10 characters, that says what makes the construct dangerous). Sort by position, then by kind (alphabetical order of the kind string). `position` is the index, in characters, of the quantifier the finding points at, which is its first character (`{` for a counted repeat).

For every unbounded repeat `R` (a repeat with `*`, `+` or `{n,}`) with body `B`:

- **`nested-quantifier`** at the quantifier of `R`, when `B` contains an unbounded repeat anywhere inside it **and** `first(B)` and `last(B)` share a character.
- **`overlapping-alternation`** at the quantifier of `R`, when somewhere inside `B` there is an alternation (two or more branches) whose branches' `first` sets overlap for at least one pair of branches.

For every pair of neighbouring items in a sequence (no other item between them) where both are unbounded repeats and `last(first item)` overlaps `first(second item)`:

- **`adjacent-overlap`** at the quantifier of the second repeat.

Every enclosing repeat is reported, so `((a+)+)+` gives two findings. The same repeat can give two findings of different kinds. Use these sets:

- a literal, `.`, an escape or a class is a set of characters. Compare over the universe U+0000 to U+00FF plus every character that appears in the pattern, so `\W` and `[^a]` are finite. `.` excludes `\n`.
- `^` and `$` are empty and nullable: `first` and `last` of an anchor are the empty set.
- a group: `first`/`last` are the union over its branches, and it is nullable when any branch is.
- a repeat: the sets of its body, nullable when `min` is 0 or the body is nullable.

Invalid syntax: `Analyze` and `Validate` return a `*PatternError` with the `message` naming the problem and ending in `at position N` (for example `missing ) at position 2`). The position is:

| Problem | Example | Position |
|---|---|---|
| a quantifier with nothing to repeat (pattern start, after `(`, after `\|`) | `*`, `a\|*`, `(*)`, `{2}` | the quantifier |
| a quantifier right after another quantifier, including `a+?` and `a{2}{3}` | `a**` | the second quantifier |
| a quantifier after `^` or `$` | `^*`, `a$+` | the quantifier |
| `)` with no `(` | `a)`, `(a))` | that `)` |
| `(` never closed | `(a\|b` | the length of the pattern |
| trailing backslash | `ab\` | the backslash |
| unterminated class | `x[a` | the `[` |
| a `(?` that is not `(?:` | `(?=a)`, `(?` | the `?` |
| a reversed range | `[z-a]` | the start of the range |
| `{n,m}` with `m < n` | `a{3,1}` | the `{` |

Positions count characters, not bytes or UTF-16 units: in `😀😀*+` the error is at 3. The analysis must take a fraction of a second on a pattern of a few thousand characters, with 300 nested findings and 60 levels of nesting.

### `validate`

Checks `text` against `pattern` using the host engine (`regexp.Compile(pattern)` and `MatchString`, a search, not a full match) after two defenses, in this order:

1. If the text is longer than the maximum (runes (`utf8.RuneCountInString`)), return `too-long`. This happens before the pattern is even parsed, so an invalid pattern with too-long input still reports `too-long`.
2. Run `analyze`. If it reports anything, return `unsafe-pattern` without running the engine. An invalid pattern is an error, exactly as in `analyze`.
3. Otherwise match. Return `Result{OK: true}` (empty `Reason`) on a match and the reason `no-match` when there is none.

The maximum is 1000 by default. A non-positive maximum is a caller bug: throw an error.

### `rewrites`

Return an object that maps each id to a **safe pattern that accepts and rejects exactly the same strings** as the dangerous pattern, and that your own `analyze` reports nothing for. The six dangerous patterns (each is used as a search, and all are anchored):

| id | dangerous pattern | what it accepts |
|---|---|---|
| `nested-plus` | `^(a+)+$` | one or more `a` |
| `alternation` | `^(a\|aa)+$` | one or more `a` |
| `words` | `^(\w+\s?)*$` | words with optional single whitespace between and after, or nothing |
| `double-x` | `^(x+x+)+y$` | two or more `x`, then `y` |
| `padded-words` | `^(\s*\w+\s*)+$` | at least one word character; only word characters and whitespace |
| `comma-lists` | `^(.*,)*$` | empty, or text ending in `,` where no line break appears |

The tests compare your rewrite with the original on every string of up to 9 characters over a small alphabet (`a` and `b`; `a`, space and `-`; `x` and `y`; `a`, `,` and `b`), and then run it on adversarial inputs of 10000 to 20000 characters. The rewrite tests match in a goroutine and fail after 8 seconds if it has not finished. Read the table literally: in `words` there is at most one whitespace character between words, so `a  b` (two spaces) must be rejected by both patterns.

**Go is not vulnerable to this.** The `regexp` package implements RE2: it simulates an automaton, like the matcher in lesson 15.03, and runs in time linear in the input for any pattern. `^(a+)+$` against 5000 `a` characters and a `!` finishes at once. You still write the checker, because the same patterns are dangerous in the JavaScript, Python, Java, PCRE and .NET engines that your Go service may ship to (patterns stored in a database, sent to a browser, or passed to another tool), and because a flagged pattern is usually a sign of an ambiguous grammar. RE2 has its own limits: a repeat count above 1000 and very large patterns are rejected at compile time, which is why `Validate` returns the compile error instead of panicking. The rewrite tests still run on `regexp`, so they check equivalence and the finished result, not speed.

## Tips

- Write the parser first and check it on the invalid-syntax table, then `nullable`, `first` and `last`, then the three findings. Each is a short function over the syntax tree.
- Represent character sets as sets of code points over the finite universe described above. Building them costs about 260 entries per atom, which is fast enough.
- For the rewrites, run the original and your candidate side by side on the short strings, and print the first disagreement. A common trap: `^(\w+\s?)*$` accepts `""` and `"a b "` but not `"a  b"`.
- Rewrites that use non-capturing groups with an unambiguous boundary, like `(?:\w+\s)*\w*`, stay linear because each repetition ends at a whitespace character that the body cannot contain.

## Run

```bash
npm run go -- check 15.04
```

Edit `exercise.go`. The check runs the tests against your file.

## Other languages

[JavaScript](../../../node/15-text/04-regex-safety/README.md), [Python](../../../python/15-text/04-regex-safety/README.md).

Background: [Text and regular expressions](../../../../curriculum/text/README.md) and the chapter [Catastrophic backtracking](../../../../curriculum/text/07-catastrophic-backtracking.md). The automaton approach that avoids the problem entirely is lesson 15.03.
