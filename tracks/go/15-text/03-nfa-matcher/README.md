# A Thompson NFA matcher

Most regular expression engines in popular languages match by backtracking: they try one alternative, and on failure go back and try the next. That is easy to write and can take exponential time. `(a*)*b` against fifty `a` characters and no `b` keeps a backtracking engine busy for longer than you will wait, and a user-supplied pattern or input like that is a denial-of-service bug (ReDoS). Ken Thompson's 1968 construction avoids the problem: compile the pattern to a nondeterministic finite automaton (NFA) and simulate all of its possible positions at once. The time is proportional to input length times pattern size, whatever the pattern. In this lesson you write that matcher for a small syntax.

## Concepts

- **Three stages.** Parse the pattern into a syntax tree (AST), compile the tree into NFA states, simulate the NFA over the text.
- **Grammar.** Alternation binds loosest, then concatenation, then the postfix operators `*`, `+`, `?`, which bind to the preceding atom:

  ```
  alt    = concat ( "|" concat )*
  concat = repeat*
  repeat = atom ( "*" | "+" | "?" )?
  atom   = "(" alt ")" | "." | "^" | "$" | "\" any-char | literal
  ```

  So `ab|cd` is `(ab)|(cd)`, and `ab*` is `a(b*)`. Write it as recursive descent: one function per rule.
- **NFA states.** Each state either consumes one character (`char c`, `any`) and moves on, or is an epsilon transition that moves without consuming: `split` goes to two states, and the anchors `^` and `$` pass only at the start or end of the text. One state, `match`, accepts.
- **Fragments.** Compile each AST node into a fragment that leads to "the state that comes next". Building back to front (the last item of a concatenation first) gives you that state for free. Loops point back at a `split`:

  ```
  a*     split -> a -> (back to split)
           \-> next
  a+     a -> split -> (back to a)
                  \-> next
  a?     split -> a -> next
           \-> next
  a|b    split -> a -> next
           \-> b -> next
  ```
- **Simulation.** Keep the *set* of states the NFA can be in. For each character, move every `char` or `any` state that accepts it, then add everything reachable through epsilon transitions (the epsilon closure). The set never holds more than one copy of a state, so one step costs at most the number of states. That is why `(a*)*` cannot blow up: the loop `split -> split` is visited once per step, not forever. Your closure must mark visited states or it will loop on empty loops.
- **Searching.** The matcher finds the pattern anywhere in the text. Rather than trying every start position separately, add the start state to the set again at every position. Anchors are checked during the closure, which knows the current position and the text length.

## Your task

Syntax to support:

| Syntax | Meaning |
|---|---|
| `c` | the character `c` itself |
| `.` | any one character except newline (`\n`) |
| `*`, `+`, `?` | zero or more, one or more, zero or one of the preceding atom |
| `a\|b` | `a` or `b`; either side may be empty |
| `( ... )` | group; may be empty, may be repeated, may nest |
| `^` | matches only at the very start of the text |
| `$` | matches only at the very end of the text (not before a final newline, and there is no multiline mode) |
| `\c` | the character `c` literally, for any `c`. `\.` is a dot and `\\` is a backslash. `\n` is the letter `n`, not a newline. |

Everything else is an ordinary character, including `{`, `}`, `[`, `]`. The empty pattern matches every text. Matching is a search: `abc` matches `xxabcxx`.

Signatures:

```go
type PatternError struct {
	Msg string
	Pos int // index, in runes, of the offending character
}
func (e *PatternError) Error() string // Msg plus the position, e.g. "unmatched ) at position 1"

type Matcher struct{ /* yours */ }

func Compile(pattern string) (*Matcher, error)
func (m *Matcher) MatchString(text string) bool
```

`Compile` returns a nil `*Matcher` and a `*PatternError` for invalid syntax. `MatchString` reports whether the pattern matches anywhere in `text`. A compiled `Matcher` keeps no state between calls.

Positions and text are counted in runes, not bytes: in `"😀😀*+"` the error is at position 3. Convert with `[]rune(s)`.

Syntax errors and the position of each (0-based):

- A quantifier with nothing to repeat: at the start of the pattern, after `(`, or after `|`. Position: the quantifier. `*` fails at 0, `a|*` at 2, `(*)` at 1.
- A quantifier directly after another quantifier, including `a+?` (no lazy quantifiers) and `a**`. Position: the second quantifier.
- A quantifier after `^` or `$`. Position: the quantifier. `^*` fails at 1.
- A `)` without a matching `(`. Position: that `)`. `a)` fails at 1 and `(a))` at 3.
- A `(` that is never closed. Position: the length of the pattern (the end). `(a` fails at 2, `(a|b` at 4.
- A backslash as the last character. Position: the backslash. `ab\` fails at 2.

`(^a)*` and `()*` are valid even though they repeat something that can match the empty string. The matcher must still terminate.

Your matcher is tested against `regexp` (with the `(?s)` flag) on more than two thousand pattern and input pairs plus three hundred random patterns, so the semantics must agree with it on this syntax. It must also be linear: `(a*)*b` against 5000 `a` characters, and several similar patterns (`^(a+)+$`, `^(a|aa)+$`, `(x+x+)+y`), have to finish in a couple of seconds at most.

Tips:

- Do not use the built-in engine inside your solution.
- Put the states in an array and refer to them by index. The accepting state can be index 0.
- Use a set for the current and next states so a state is added once per step.
- Build the compile step recursively on the AST, and keep the closure iterative or bounded by the visited set.

## Run

```bash
npm run go -- check 15.03
```

Edit `exercise.go`. The check runs the tests against your file.

## Other languages

[JavaScript](../../../node/15-text/03-nfa-matcher/README.md), [Python](../../../python/15-text/03-nfa-matcher/README.md).

Background: [Text and regular expressions](../../../../curriculum/text/README.md).
