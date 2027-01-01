# Catastrophic backtracking and ReDoS

A regular expression engine that backtracks can take exponential time on an input that a human would call trivial. One request with a few dozen well-chosen characters then pins a CPU core for hours, and because most runtimes run a match on the thread that serves the request, the server stops answering. This attack is called ReDoS (regular expression denial of service). This chapter explains how a backtracking engine works, why some patterns make it explode, how to measure that in Node.js and Python, why Go's `regexp` package cannot be attacked this way, and what to do in a service that matches patterns against untrusted input.

## Twenty-one characters

The pattern `^(a+)+$` means "one or more groups, each of one or more `a`, and then the end of the string". Feed it a string of `a` characters followed by one `b`, so that the match must fail. These timings come from `blowup.mjs` and `blowup.py` in this chapter, run on an Intel Core i5-10210U laptop with Node.js 22.23 and Python 3.15:

```text
                n=14      n=18      n=21
Node.js         1.0 ms    2.4 ms    18.0 ms
Python          1.0 ms   14.8 ms   139.5 ms
```

Three more characters cost about eight times more, which is one doubling per character. The line of reasoning is simple and unpleasant: at 30 characters Python needs about a minute, at 40 characters about 20 hours, at 50 characters more than two years. The input is shorter than this sentence. The full measurements are in [the table below](#measured-blow-up).

Two production outages started this way. In 2016 Stack Overflow went down for 34 minutes because of a pattern that trims whitespace. In 2019 Cloudflare served `502` errors on every domain for 27 minutes because of a firewall rule. Both are described [later in this chapter](#real-incidents).

## How a backtracking engine matches

Most regular expression engines in application languages (V8's Irregexp in Node.js, Python's `re`, PCRE, Java, Ruby) are **backtracking** engines. They walk through the pattern from left to right, and at every choice they commit to one alternative and remember the others:

- A greedy quantifier such as `a+` first takes as many characters as it can. It remembers every shorter length as a **choice point**.
- An alternation `x|y` tries `x` first and remembers `y`.
- When a later part of the pattern fails, the engine returns to the most recent choice point, restores the input position and takes the next alternative. This is **backtracking**.
- The match fails only after every choice point has been tried and exhausted.

The engine is a depth-first search through a tree of choices. A successful match usually ends the search early. A failing match must visit the whole tree. The tree is small for most patterns, and for a few patterns its size doubles with every character of input.

### A trace on a tiny input

Take `^(a+)+b` and the input `aaac`. It cannot match, because there is no `b`. The inner `a+` matches a run of `a` characters, and the outer `+` repeats that group. To see the work, [`trace.mjs`](examples/07-catastrophic-backtracking/trace.mjs) implements this one pattern by hand as two functions that call each other, and records every sequence of groups that reaches the final test for `b`. Each function takes a position and a **continuation**: the code that matches the rest of the pattern.

<!-- example:text/07-catastrophic-backtracking/trace.mjs -->
**Node.js** (`trace.mjs`)

```js
// A tiny backtracking matcher for /^(a+)+b/ that counts its work.
// Each matcher takes the input, a position, and a continuation k(end) that tries the rest of the pattern.
import assert from 'node:assert/strict';

function run(input) {
  let steps = 0; // every time a+ hands a candidate end position to the rest of the pattern
  const splits = []; // every sequence of groups that reached the final 'b' test
  const current = [];

  // a+ is greedy: take the longest run of 'a', then give characters back one at a time.
  const aPlus = (i, k) => {
    let longest = i;
    while (input[longest] === 'a') longest++;
    for (let end = longest; end > i; end--) {
      steps++;
      current.push(input.slice(i, end));
      if (k(end)) return true;
      current.pop();
    }
    return false;
  };

  // (a+)+ is greedy too: after one group, try another group before trying to continue.
  const group = (i, k) => aPlus(i, (end) => group(end, k) || k(end));

  const tail = (end) => {
    splits.push(current.join('|')); // the groups chosen so far, then test the literal 'b'
    return input[end] === 'b';
  };
  const matched = group(0, tail);
  return { matched, steps, splits };
}

// Input "aaac": the pattern cannot match, so the engine tries every sequence of groups that fits in "aaa".
const small = run('aaac');
console.log('group sequences tried for "aaac":');
for (const s of small.splits) console.log('  ' + s);
assert.equal(small.matched, false);
assert.deepEqual(small.splits, ['aaa', 'aa|a', 'aa', 'a|aa', 'a|a|a', 'a|a', 'a']);

// One more 'a' doubles the number of sequences and roughly doubles the steps.
const counts = [];
for (let n = 4; n <= 16; n += 4) counts.push([n, run('a'.repeat(n) + 'c')]);
for (const [n, r] of counts) console.log(`n=${n}: ${r.splits.length} sequences, ${r.steps} steps`);
for (const [n, r] of counts) assert.equal(r.splits.length, 2 ** n - 1); // every composition of every m <= n
for (let i = 1; i < counts.length; i++) {
  const ratio = counts[i][1].steps / counts[i - 1][1].steps;
  assert.ok(ratio > 14 && ratio < 18, `4 more characters should multiply the work by about 16, got ${ratio}`);
}
console.log('ok');
```
<!-- /example:text/07-catastrophic-backtracking/trace.mjs -->
<!-- example:text/07-catastrophic-backtracking/trace.py -->
**Python** (`trace.py`)

```python
# A tiny backtracking matcher for /^(a+)+b/ that counts its work.
# Each matcher takes a position and a continuation k(end) that tries the rest of the pattern.


def run(text):
    steps = 0  # every time a+ hands a candidate end position to the rest of the pattern
    splits = []  # every sequence of groups that reached the final 'b' test
    current = []

    def a_plus(i, k):
        nonlocal steps
        # a+ is greedy: take the longest run of 'a', then give characters back one at a time.
        longest = i
        while longest < len(text) and text[longest] == 'a':
            longest += 1
        for end in range(longest, i, -1):
            steps += 1
            current.append(text[i:end])
            if k(end):
                return True
            current.pop()
        return False

    def group(i, k):
        # (a+)+ is greedy too: after one group, try another group before trying to continue.
        return a_plus(i, lambda end: group(end, k) or k(end))

    def tail(end):
        splits.append('|'.join(current))
        return text[end:end + 1] == 'b'

    return group(0, tail), steps, splits


# Input "aaac": the pattern cannot match, so the engine tries every sequence of groups that fits in "aaa".
matched, _, splits = run('aaac')
print('group sequences tried for "aaac":')
for s in splits:
    print('  ' + s)
assert matched is False
assert splits == ['aaa', 'aa|a', 'aa', 'a|aa', 'a|a|a', 'a|a', 'a']

# One more 'a' doubles the number of sequences and roughly doubles the steps.
counts = []
for n in range(4, 17, 4):
    _, steps, splits = run('a' * n + 'c')
    counts.append((n, steps, len(splits)))
    print(f'n={n}: {len(splits)} sequences, {steps} steps')
for n, steps, sequences in counts:
    assert sequences == 2 ** n - 1  # every composition of every m <= n
for (_, before, _), (_, after, _) in zip(counts, counts[1:]):
    assert 14 < after / before < 18, 'four more characters should multiply the work by about 16'
print('ok')
```
<!-- /example:text/07-catastrophic-backtracking/trace.py -->
<!-- example:text/07-catastrophic-backtracking/trace.go -->
**Go** (`trace.go`)

```go
// A tiny backtracking matcher for /^(a+)+b/ that counts its work.
// Each matcher takes a position and a continuation k(end) that tries the rest of the pattern.
package main

import (
	"fmt"
	"reflect"
	"strings"
)

type result struct {
	matched bool
	steps   int      // every time a+ hands a candidate end position to the rest of the pattern
	splits  []string // every sequence of groups that reached the final 'b' test
}

func run(text string) result {
	var r result
	var current []string

	var group func(i int, k func(int) bool) bool
	// a+ is greedy: take the longest run of 'a', then give characters back one at a time.
	aPlus := func(i int, k func(int) bool) bool {
		longest := i
		for longest < len(text) && text[longest] == 'a' {
			longest++
		}
		for end := longest; end > i; end-- {
			r.steps++
			current = append(current, text[i:end])
			if k(end) {
				return true
			}
			current = current[:len(current)-1]
		}
		return false
	}
	// (a+)+ is greedy too: after one group, try another group before trying to continue.
	group = func(i int, k func(int) bool) bool {
		return aPlus(i, func(end int) bool { return group(end, k) || k(end) })
	}
	tail := func(end int) bool {
		r.splits = append(r.splits, strings.Join(current, "|"))
		return end < len(text) && text[end] == 'b'
	}
	r.matched = group(0, tail)
	return r
}

func check(ok bool, format string, args ...any) {
	if !ok {
		panic(fmt.Sprintf(format, args...))
	}
}

func main() {
	// Input "aaac": the pattern cannot match, so the engine tries every sequence of groups that fits in "aaa".
	small := run("aaac")
	fmt.Println(`group sequences tried for "aaac":`)
	for _, s := range small.splits {
		fmt.Println("  " + s)
	}
	check(!small.matched, "aaac must not match")
	check(reflect.DeepEqual(small.splits, []string{"aaa", "aa|a", "aa", "a|aa", "a|a|a", "a|a", "a"}), "unexpected splits %v", small.splits)

	// One more 'a' doubles the number of sequences and roughly doubles the steps.
	var prev float64
	for n := 4; n <= 16; n += 4 {
		r := run(strings.Repeat("a", n) + "c")
		fmt.Printf("n=%d: %d sequences, %d steps\n", n, len(r.splits), r.steps)
		check(len(r.splits) == 1<<n-1, "n=%d: want %d sequences, got %d", n, 1<<n-1, len(r.splits)) // every composition of every m <= n
		if prev != 0 {
			ratio := float64(r.steps) / prev
			check(ratio > 14 && ratio < 18, "four more characters should multiply the work by about 16, got %v", ratio)
		}
		prev = float64(r.steps)
	}
	fmt.Println("ok")
}
```
<!-- /example:text/07-catastrophic-backtracking/trace.go -->

The programs print the same output:

```text
group sequences tried for "aaac":
  aaa
  aa|a
  aa
  a|aa
  a|a|a
  a|a
  a
n=4: 15 sequences, 15 steps
n=8: 255 sequences, 255 steps
n=12: 4095 sequences, 4095 steps
n=16: 65535 sequences, 65535 steps
```

Each line is one attempt: the groups, separated by `|`, that the engine had chosen when it tested for `b`. Read them in order:

1. `aaa`: the first `a+` takes all three characters. The next character is `c`, not `b`. Fail.
2. The outer `+` gives the engine another option first (try one more group), but no `a` is left. So the engine backs up: the first group gives back one character and becomes `aa`.
3. `aa|a`: the second group takes the last `a`. Test for `b`: fail.
4. `aa`: the second group is not needed, so the engine tests `b` right after `aa`. Fail.
5. The first group gives back another character and becomes `a`. Now the second group can take `aa` (`a|aa`), or `a` followed by a third group `a` (`a|a|a`), or stop after `a|a`, or stop after `a`.

*Figure: the seven attempts for `^(a+)+b` on `aaac`, as a tree of group sequences. The number on each node is the order in which the engine tests it for `b`.*

```mermaid
flowchart TD
    R["start"] --> A["1: aaa"]
    R --> B["3: aa"]
    R --> C["7: a"]
    B --> B1["2: aa|a"]
    C --> C1["4: a|aa"]
    C --> C2["6: a|a"]
    C2 --> C3["5: a|a|a"]
```

The engine visits the children of a node (more groups) before it tests the node itself, so the numbers count the tests in the order the program printed them.

A string of `n` characters can be cut into groups of consecutive `a` characters in `2^(n-1)` ways, because each of the `n-1` gaps between characters is either a group boundary or not. The engine also tests the sequences that stop before the end of the input, which gives `2^n - 1` attempts in total. The last four lines of the output confirm it: 15, 255, 4,095 and 65,535 for `n` = 4, 8, 12 and 16. Each added character doubles the work.

### Why a failing match is the dangerous case

The number of ways to match grows exponentially, but a match that succeeds stops at the first way. `^(a+)+$` on `aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa` (all `a`) matches on the first attempt. Only the failing input forces the engine to prove that none of the `2^n` ways works. An attacker does not need to know how the pattern is written: appending one character that cannot match is enough, and validation code receives exactly such inputs.

The conditions for catastrophic backtracking are:

1. The pattern can match the same text in many different ways.
2. The overall match fails, so no way is ever accepted.
3. The engine has no memory of what it already tried, so it tries every way again.

Condition 3 is the design decision that the next section contrasts. Conditions 1 and 2 are properties of the pattern and the input.

## Patterns that blow up

The cost depends on how many different ways a pattern can divide the same text between its parts. Two families cover almost every incident.

**Exponential: a quantified group whose body can match the same text in more than one way.** Each repetition multiplies the number of divisions.

| Pattern | Why the text can be divided in many ways | Ways for `n` characters |
|---|---|---|
| `(a+)+` | the inner run of `a` can end anywhere | `2^(n-1)` |
| `(a\|a)*` | both branches match the same character | `2^n` |
| `(a\|aa)+` | `a` and `aa` both fit where one `a` is | Fibonacci(`n`), about `1.6^n` |
| `(.*)*` | `.` overlaps with itself across iterations | exponential |
| `(\w+\s?)*` | `\s?` may be empty, so `\w+` can be split anywhere in a word | `2^(n-1)` |
| `(\d+,?)+` | the comma is optional, so the digits can be split anywhere | `2^(n-1)` |

**Polynomial: adjacent quantifiers that match the same characters, or an unanchored search that restarts at every position.** Each extra overlapping quantifier adds one to the exponent of `n`.

| Pattern | Why | Growth |
|---|---|---|
| `\s*\s*x` | the boundary between the two `\s*` can be anywhere in a run of spaces | `n^2` |
| `\s*\s*\s*x` | two boundaries | `n^3` |
| `.*.*=.*` | three `.*` share the text before and after `=` | `n^3` on failure |
| `\s+$` (not anchored at the start) | the search restarts at every space of a run, and each attempt scans to the end of the run | `n^2` |

Polynomial patterns are less dramatic, and they are also more common in real code. At `n` = 20,000 an `n^2` pattern performs 200 million steps, which is a few hundred milliseconds to seconds per request. An `n^3` pattern at the same size is not usable.

JavaScript adds one detail. The specification rejects an iteration beyond the required minimum that matches the empty string (ECMA-262, pattern semantics, RepeatMatcher), so `(a*)*` cannot loop forever on empty matches. It is still exponential, as the V8 team shows with `/(a*)*b/.exec('a'.repeat(100))` in the article linked under [References](#references).

### Lazy quantifiers and anchors do not fix it

A lazy quantifier (`.*?`) changes the order in which the engine tries the choices. It does not remove any of them, so a failing match still visits the whole tree. Cloudflare's postmortem measured this: the pattern `.*.*=.*;` takes 555 steps on `x=x` whether the quantifiers are greedy or lazy. Anchoring with `^` removes the restart at every start position, but it does nothing for nested quantifiers inside the anchored match.

## Measured blow-up

[`blowup.mjs`](examples/07-catastrophic-backtracking/blowup.mjs), `blowup.py` and `blowup.go` time the patterns from the tables above, on the same inputs in each language. The inputs are `n` copies of `a` plus `b` (for `(a+)+` and `(a|a)*`), `n` copies of `a` (for `(.*)*x`) and `n` spaces (for the whitespace patterns), so that every match fails. Each example asserts that the growth is steeper than linear, with thresholds far below the expected ratio so that a slow or a fast machine passes.

<!-- example:text/07-catastrophic-backtracking/blowup.mjs -->
**Node.js** (`blowup.mjs`)

```js
// Time dangerous patterns on growing input with V8's backtracking engine (Irregexp).
import assert from 'node:assert/strict';

const bestOf = (runs, fn) => {
  let best = Infinity;
  for (let i = 0; i < runs; i++) {
    const t = performance.now();
    fn();
    best = Math.min(best, performance.now() - t);
  }
  return best;
};

// Exponential: n characters that almost match, then one that makes the match fail.
const exponential = [
  ['^(a+)+$', /^(a+)+$/, (n) => 'a'.repeat(n) + 'b'],
  ['^(a|a)*$', /^(a|a)*$/, (n) => 'a'.repeat(n) + 'b'],
  ['^(.*)*x', /^(.*)*x/, (n) => 'a'.repeat(n)],
];
const sizes = [14, 18, 21];
for (const [name, re, make] of exponential) {
  const ms = sizes.map((n) => bestOf(1, () => assert.equal(re.test(make(n)), false)));
  console.log(`${name.padEnd(10)} ` + sizes.map((n, i) => `n=${n}: ${ms[i].toFixed(1)} ms`).join('  '));
  // 3 more characters should cost about 2^3 = 8 times more. Require only 3x so slow and fast machines pass.
  assert.ok(ms[2] / Math.max(ms[1], 0.01) > 3, `${name} did not grow exponentially: ${ms}`);
}

// Polynomial: k adjacent quantifiers over the same characters can split the input in about n^k ways.
// Growing the input 4x should cost about 4^k times more (16x for k=2, 64x for k=3). Linear would be 4x.
const polynomial = [
  ['\\s+$', /\s+$/, (n) => ' '.repeat(n) + 'x', 1000, 2, 6], // unanchored: every start position is a fresh attempt
  ['^\\s*\\s*x', /^\s*\s*x/, (n) => ' '.repeat(n), 1000, 2, 6],
  ['^\\s*\\s*\\s*x', /^\s*\s*\s*x/, (n) => ' '.repeat(n), 100, 3, 24],
];
for (const [name, re, make, n, , minRatio] of polynomial) {
  const small = bestOf(3, () => re.test(make(n)));
  const large = bestOf(3, () => re.test(make(4 * n)));
  console.log(`${name.padEnd(13)} n=${n}: ${small.toFixed(1)} ms  n=${4 * n}: ${large.toFixed(1)} ms`);
  assert.ok(large / Math.max(small, 0.01) > minRatio, `${name}: expected super-linear growth`);
}
console.log('ok');
```
<!-- /example:text/07-catastrophic-backtracking/blowup.mjs -->
<!-- example:text/07-catastrophic-backtracking/blowup.py -->
**Python** (`blowup.py`)

```python
# Time dangerous patterns on growing input with Python's backtracking engine (re).
import re
import time


def best_of(runs, fn):
    best = float('inf')
    for _ in range(runs):
        t = time.perf_counter()
        fn()
        best = min(best, (time.perf_counter() - t) * 1000)
    return best


# Exponential: n characters that almost match, then one that makes the match fail.
exponential = [
    ('^(a+)+$', re.compile(r'^(a+)+$'), lambda n: 'a' * n + 'b'),
    ('^(a|a)*$', re.compile(r'^(a|a)*$'), lambda n: 'a' * n + 'b'),
    ('^(.*)*x', re.compile(r'^(.*)*x'), lambda n: 'a' * n),
]
sizes = [14, 18, 21]
for name, rx, make in exponential:
    ms = []
    for n in sizes:
        text = make(n)
        ms.append(best_of(1, lambda: rx.search(text)))
        assert rx.search(text) is None  # the match fails, slowly
    print(f'{name:<10} ' + '  '.join(f'n={n}: {t:.1f} ms' for n, t in zip(sizes, ms)))
    # 3 more characters should cost about 2^3 = 8 times more. Require only 3x so slow and fast machines pass.
    assert ms[2] / max(ms[1], 0.01) > 3, f'{name} did not grow exponentially: {ms}'

# Polynomial: k adjacent quantifiers over the same characters can split the input in about n^k ways.
# Growing the input 4x should cost about 4^k times more (16x for k=2, 64x for k=3). Linear would be 4x.
polynomial = [
    (r'\s+$', re.compile(r'\s+$'), lambda n: ' ' * n + 'x', 1000, 6),  # unanchored: every start position is a fresh attempt
    (r'^\s*\s*x', re.compile(r'^\s*\s*x'), lambda n: ' ' * n, 1000, 6),
    (r'^\s*\s*\s*x', re.compile(r'^\s*\s*\s*x'), lambda n: ' ' * n, 100, 24),
]
for name, rx, make, n, min_ratio in polynomial:
    small = best_of(3, lambda: rx.search(make(n)))
    large = best_of(3, lambda: rx.search(make(4 * n)))
    print(f'{name:<13} n={n}: {small:.1f} ms  n={4 * n}: {large:.1f} ms')
    assert large / max(small, 0.01) > min_ratio, f'{name}: expected super-linear growth'
print('ok')
```
<!-- /example:text/07-catastrophic-backtracking/blowup.py -->
<!-- example:text/07-catastrophic-backtracking/blowup.go -->
**Go** (`blowup.go`)

```go
// Time the same dangerous patterns with Go's regexp package (RE2): matching time is linear in the input.
package main

import (
	"fmt"
	"regexp"
	"strings"
	"time"
)

func bestOf(runs int, fn func()) float64 {
	best := 1e18
	for i := 0; i < runs; i++ {
		start := time.Now()
		fn()
		if ms := float64(time.Since(start)) / float64(time.Millisecond); ms < best {
			best = ms
		}
	}
	return best
}

func check(ok bool, format string, args ...any) {
	if !ok {
		panic(fmt.Sprintf(format, args...))
	}
}

func main() {
	// The inputs that make Node.js and Python take hundreds of milliseconds at n=21.
	cases := []struct {
		name  string
		re    *regexp.Regexp
		input func(n int) string
	}{
		{"^(a+)+$", regexp.MustCompile(`^(a+)+$`), func(n int) string { return strings.Repeat("a", n) + "b" }},
		{"^(a|a)*$", regexp.MustCompile(`^(a|a)*$`), func(n int) string { return strings.Repeat("a", n) + "b" }},
		{"^(.*)*x", regexp.MustCompile(`^(.*)*x`), func(n int) string { return strings.Repeat("a", n) }},
	}
	sizes := []int{14, 18, 21}
	for _, c := range cases {
		line := fmt.Sprintf("%-10s ", c.name)
		for _, n := range sizes {
			text := c.input(n)
			ms := bestOf(1, func() { check(!c.re.MatchString(text), "%s must not match", c.name) })
			line += fmt.Sprintf(" n=%d: %.3f ms", n, ms)
		}
		fmt.Println(line)
	}

	// Linear growth: 8x the input costs about 8x the time. Quadratic growth would cost 64x.
	// Require less than 40x, which tolerates timer noise on a slow machine.
	for _, c := range cases[:1] {
		small := bestOf(3, func() { c.re.MatchString(c.input(50_000)) })
		large := bestOf(3, func() { c.re.MatchString(c.input(400_000)) })
		fmt.Printf("%s  n=50000: %.1f ms  n=400000: %.1f ms\n", c.name, small, large)
		check(large/small < 40, "expected linear growth, got %.1fx for 8x input", large/small)
	}

	// The polynomial patterns of the Node.js and Python examples, at sizes where those engines would need seconds.
	polynomial := []struct {
		name  string
		re    *regexp.Regexp
		input func(n int) string
	}{
		{`\s+$`, regexp.MustCompile(`\s+$`), func(n int) string { return strings.Repeat(" ", n) + "x" }},
		{`^\s*\s*x`, regexp.MustCompile(`^\s*\s*x`), func(n int) string { return strings.Repeat(" ", n) }},
		{`^\s*\s*\s*x`, regexp.MustCompile(`^\s*\s*\s*x`), func(n int) string { return strings.Repeat(" ", n) }},
	}
	for _, c := range polynomial {
		small := bestOf(3, func() { c.re.MatchString(c.input(50_000)) })
		large := bestOf(3, func() { c.re.MatchString(c.input(400_000)) })
		fmt.Printf("%-13s n=50000: %.1f ms  n=400000: %.1f ms\n", c.name, small, large)
		check(large/small < 40, "%s: expected linear growth, got %.1fx for 8x input", c.name, large/small)
	}
	fmt.Println("ok")
}
```
<!-- /example:text/07-catastrophic-backtracking/blowup.go -->

One run on the laptop named above (Node.js 22.23, Python 3.15.3, Go 1.27.5; milliseconds, best of one run for the exponential rows and best of three for the others):

| Pattern | Input | Node.js | Python | Go |
|---|---|---|---|---|
| `^(a+)+$` | `n=14` | 1.0 | 1.0 | 0.012 |
| | `n=18` | 2.4 | 14.8 | 0.001 |
| | `n=21` | 18.0 | 139.5 | 0.001 |
| | `n=50,000` / `400,000` (Go) | | | 3.0 / 35.1 |
| `^(a\|a)*$` | `n=14` | 1.7 | 2.1 | 0.002 |
| | `n=18` | 4.0 | 32.7 | 0.001 |
| | `n=21` | 31.2 | 303.6 | 0.001 |
| `^(.*)*x` | `n=14` | 1.5 | 3.2 | 0.001 |
| | `n=18` | 4.1 | 41.8 | 0.001 |
| | `n=21` | 38.8 | 208.5 | 0.001 |
| `\s+$` | `n=1,000` | 1.8 | 6.0 | |
| | `n=4,000` | 13.5 | 100.6 | |
| | `n=50,000` / `400,000` (Go) | | | 3.8 / 18.4 |
| `^\s*\s*x` | `n=1,000` | 1.1 | 2.5 | |
| | `n=4,000` | 16.9 | 36.1 | |
| | `n=50,000` / `400,000` (Go) | | | 4.0 / 31.7 |
| `^\s*\s*\s*x` | `n=100` | 0.5 | 0.9 | |
| | `n=400` | 25.3 | 54.0 | |
| | `n=50,000` / `400,000` (Go) | | | 9.7 / 46.0 |

How to read it:

- **Exponential rows.** Between `n=18` and `n=21` the time grows 5 to 9.4 times in Python and 7.5 to 9.5 times in Node.js, around the `2^3 = 8` that one doubling per character predicts. The rows at `n=14` are dominated by fixed costs such as the first call and the timer, which is why the growth there looks weaker. The example compares `n=21` with `n=18`, not with `n=14`, for the same reason.
- **Polynomial rows.** Quadrupling the input should multiply a quadratic pattern by 16 and a cubic pattern by 64. `^\s*\s*\s*x` in Python goes from 0.9 ms to 54 ms, 60 times. A linear pattern would go up 4 times.
- **Node.js versus Python.** V8 compiles the pattern to machine code, so it is faster per step, but it follows the same search. Its curve has the same shape.
- **Go.** The exponential inputs take about a microsecond, too short for a timer to resolve. The large inputs show the real cost: 8 times the input costs 4.7 to 11.7 times the time, and the example asserts under 40 times. The cubic pattern that needs 25 ms at `n=400` in Node.js runs on 400,000 characters in 46 ms.

Extrapolated from the `n=21` row (about 2 times per added character, not measured):

| `n` | Node.js `^(a+)+$` | Python `^(a+)+$` |
|---|---|---|
| 21 | 18 ms (measured) | 140 ms (measured) |
| 30 | 9 s | 71 s |
| 40 | 2.6 hours | 20 hours |
| 50 | 110 days | 2.4 years |

Do not run these. `timeout.mjs` and `timeout.py` below use `n=60` on purpose and stop the match after 100 ms.

## Why Go's RE2 is linear

Go's `regexp` package is built on the RE2 design. It never tries one alternative at a time. It keeps the set of all pattern positions that the input read so far could have reached, and advances the whole set by one input character at a time. This is the construction Ken Thompson described in 1968, and Russ Cox's article (linked under [References](#references)) explains it in detail. The next chapter in this part, *How regex engines work* (planned), builds it step by step.

*Figure: a backtracking engine explores one path at a time and repeats work. A set-simulating engine advances all live positions together, so each input character costs at most one step per pattern position.*

```mermaid
flowchart LR
    subgraph bt["Backtracking (Node.js, Python)"]
        direction TB
        B1["choose a path"] --> B2["fail"] --> B3["return to last choice"] --> B1
    end
    subgraph sim["Set simulation (Go, RE2)"]
        direction TB
        S1["set of live positions"] --> S2["read one character"] --> S3["new set, duplicates merged"] --> S1
    end
```

For `^(a+)+$` on `aaa...ab` the set has at most two or three positions after every character: "inside the run of `a`", "after a group, may start another", and "at the end". The number of ways to reach a position does not matter, only whether it is reachable, and duplicates merge. The cost is at most the pattern size times the input length. The Go documentation promises exactly this: the package's matching is "guaranteed to run in time linear in the size of the input".

Go's implementation picks among three matchers depending on the pattern and the input size: a one-pass matcher for simple patterns, a bit-state backtracker for small inputs, and the set simulation for the rest. The backtracker records every (pattern position, input position) pair it has visited and never visits one twice, so it is linear as well. You do not choose the matcher.

### What RE2 gives up

A guarantee of linear time is only possible for features that a finite automaton can express. RE2 therefore refuses to compile some syntax:

| Feature | JavaScript | Python `re` | Go `regexp` |
|---|---|---|---|
| Backreference `\1` | yes | yes | no: `invalid escape sequence` |
| Lookahead `(?=...)` `(?!...)` | yes | yes | no: `invalid or unsupported Perl syntax` |
| Lookbehind `(?<=...)` `(?<!...)` | yes | yes (fixed width) | no: `invalid named capture` |
| Atomic group `(?>...)` | no | 3.11+ | no: `invalid or unsupported Perl syntax` |
| Possessive quantifier `a++` | no | 3.11+ | no: `invalid nested repetition operator` |
| Worst-case time | exponential | exponential | linear in the input |

`safe-rewrite.go` asserts that each of these fails to compile. The error messages in the table were captured from Go 1.27 (the example prints only the one for `\1`). `safe-rewrite.mjs` and `safe-rewrite.py` assert the JavaScript and Python rows for atomic groups and possessive quantifiers.

Backreferences and lookaround are not just missing features. Matching with backreferences is NP-hard in general, so no engine can give both backreferences and a worst-case guarantee. If a pattern needs `\1`, you are using a backtracking engine, and the defenses in the rest of this chapter apply.

Go also limits the size of a pattern. A repeat count above 1,000 is rejected, and nested repeat counts multiply: `(a{1000}){1000}`, `((a{100}){100}){100}` and `(((a{10}){10}){10}){10}` all fail with `invalid repeat count`. This keeps the compiled program, and so the product `pattern size × input length`, bounded.

RE2 is not free. The guarantee is linear time, not fast time: 400,000 characters cost 20 to 45 milliseconds in the measurements above. On common patterns, V8 reports that its own linear engine is orders of magnitude slower than Irregexp, and the same trade applies to any set-simulating engine against compiled backtracking code. The trade is worth it when the pattern or the input is not under your control.

V8 has an experimental linear-time engine behind flags (`--enable-experimental-regexp-engine-on-excessive-backtracks`, `--regexp-backtracks-before-fallback`, and the `l` regular expression flag). See [Timeouts and limits](#timeouts-and-limits-what-is-possible) for what it covers.

## Real incidents

### Stack Overflow, July 20, 2016

A post containing about 20,000 consecutive whitespace characters was shown on the home page. The site ran the pattern `^[\s\u200c]+|[\s\u200c]+$` to trim whitespace from the start and end of each line. The postmortem reduces it to `\s+$`.

On a run of 20,000 spaces that is followed by a non-space, the engine starts at the first space, consumes all 20,000, fails at `$`, backtracks through each shorter length, and then starts over at the second space. The postmortem counts `20,000 + 19,999 + ... + 1 = 199,990,000` character-class checks. This is the quadratic row `\s+$` in the table above, not exponential growth, and it was enough. The home page became slow enough that the load balancer's health check, which requested the home page, failed on every web server and took all of them out of rotation. The outage lasted 34 minutes from 14:44 UTC: 10 minutes to find the cause, 14 minutes to write the fix and 10 minutes to deploy it. The regular expression was replaced with a substring function.

Two lessons are independent of regular expressions: a health check that runs application code can turn a slow page into a total outage, and the validation of one post must not decide the availability of the home page.

Postmortem: <https://stackstatus.tumblr.com/post/147710624694/outage-postmortem-july-20-2016>

### Cloudflare, July 2, 2019

At 13:42 UTC an engineer deployed a change to the rules of the Cloudflare WAF (web application firewall) through an automatic process. The rules were set to "simulate" mode, in which traffic passes through the rule but nothing is blocked. The rule still had to execute, and it contained this pattern:

```text
(?:(?:\"|'|\]|\}|\\|\d|(?:nan|infinity|true|false|null|undefined|symbol|math)|\`|\-|\+)+[)]*;?((?:\s|-|~|!|{}|\|\||\+)*.*(?:.*=.*)))
```

The postmortem identifies `.*(?:.*=.*)` as the critical part, which behaves like `.*.*=.*`: the same adjacent overlapping quantifiers as in the polynomial table. CPU use reached almost 100% on every core that served HTTP and HTTPS traffic worldwide, and customers saw `502` errors. The team identified the WAF at 14:00, performed a "global terminate" of the component at 14:07, and traffic and CPU were normal at 14:09. The outage lasted 27 minutes.

The postmortem lists several independent causes, and only the first is the pattern itself:

- The Lua-based WAF used PCRE, a backtracking engine with no complexity guarantee.
- A protection against excessive CPU use in a regular expression had been removed by mistake weeks earlier, during a refactoring that was meant to reduce the WAF's CPU use.
- The test suite passed. It checked what the rules matched, not how much CPU they used.
- Rule changes deployed globally within seconds.

The follow-up actions included restoring the CPU protection, auditing all 3,868 managed rules for excessive backtracking, adding performance profiling of all rules to the test suite, staged rollouts of rules, and switching the WAF to RE2 or Rust's `regex` crate, which both have run-time guarantees. The postmortem gave July 31 as the target date for the switch.

Postmortem: <https://blog.cloudflare.com/details-of-the-cloudflare-outage-on-july-2-2019/>

Both incidents used patterns written by staff, not by attackers, and both were triggered by ordinary data. ReDoS needs no malice. Attackers only make it deliberate.

## Spotting dangerous patterns

Read every pattern that runs on data you do not control (request fields, headers, uploaded files, log lines from clients) with these questions:

1. **Is a quantifier applied to a group that itself contains a quantifier?** `(a+)+`, `(\w+\s?)*`, `(.*,)*`, `(\d+\.?)+`. If the inner part can match the same text in more than one way, the pattern is exponential.
2. **Do the branches of an alternation overlap?** `(a|a)*`, `(a|ab)*a`, `(\w|\d)+`, `(.|\n)*`, `(x|x?)+`. Overlap means more than one way to match.
3. **Do two adjacent quantifiers match the same characters?** `\s*\s*`, `.*.*`, `\d+\d*`, `[a-z]+\w+`. Each adds one to the exponent.
4. **Is the pattern searched through a long string, with a quantified part that the rest of the pattern can fail after?** `\s+$` restarts at every space of a run, which is quadratic. `.*foo.*bar` on a long text without `bar` is quadratic too.
5. **Is there an optional separator between repeated parts?** `(\w+\s?)*`: when the separator is optional, the boundary between parts is ambiguous.
6. **Is the input unbounded?** Every polynomial pattern is harmless on 50 characters.

Testing beats reading. A **doubling test** runs the pattern on an attack string at size `n` and at `2n`, and fails if the time more than triples. It needs no knowledge of the pattern's internals, and it is the test the Cloudflare postmortem says was missing. The attack strings are the repeated piece of the pattern followed by one character that cannot match: `a` repeated and then `!`, a space repeated and then `x`. `blowup.mjs` is a working version. Static analyzers that search for ambiguous patterns also exist, but this chapter did not test any, so none is named here.

## Rewriting patterns safely

Every fix has the same aim: **make each character of the input belong to exactly one part of the pattern**. If the text can only be divided one way, there is nothing to backtrack through. [`safe-rewrite.mjs`](examples/07-catastrophic-backtracking/safe-rewrite.mjs) checks each rewrite below: for the first, fourth and fifth rows it accepts and rejects the same strings as the original on a list of test strings, and it is fast on a hostile input that is about 24,000 times longer (50 times longer for the whitespace trim) than the one the original already finds slow. The other rows follow from the reasoning in the last column.

| Before | After | What changed |
|---|---|---|
| `^(a+)+$` | `^a+$` | The outer `+` added nothing. One run of `a` is the same language. |
| `^(a\|a)*$` | `^a*$` | Remove duplicate branches. |
| `^(a\|aa)+$` | `^a+$` | One branch covers the other. |
| `^(\w+\s?)*$` | `^(?:\w+(?:\s\w+)*\s?)?$` | Make the separator required between words, and the only optional one the trailing one. A word can no longer be split. |
| `\s+$` (search) | `(?<!\s)\s+$`, or `trimEnd()`, `rstrip()`, `strings.TrimRightFunc` | Start only where a run of whitespace begins. Better, do not use a regular expression to trim. |
| `^(.*)=(.*)$` | `^([^=]*)=(.*)$` | The first part cannot contain `=`, so the split point is the first `=`. The meaning changes (first `=` instead of last), and it is now unambiguous. |

Guidelines that produced these:

- **Remove the outer quantifier when the inner one covers it.** `(a+)+`, `(a*)*` and `(a+)*` all equal `a*` or `a+`.
- **Make alternatives disjoint.** If two branches can start with the same character, rewrite them so they cannot, for example by factoring out the common prefix: `(ab|ac)` becomes `a(b|c)`.
- **Use a negated class for "anything up to a delimiter".** `[^=]*` cannot consume the `=` that follows, so `.*` followed by `=` is never ambiguous.
- **Make separators mandatory.** A repeated item with an optional separator is ambiguous. Write `item (sep item)*`.
- **Prefer one anchored pattern to an unanchored search followed by a check.** Anchors remove the restarts.
- **Replace the pattern with code when the job is simple.** Trimming, prefix and suffix tests, splitting on a delimiter and counting characters need no regular expression.

The pair `^(\w+\s?)*$` and its rewrite show a subtle point. Both accept the empty string, `ab cd` and `ab cd `, and both reject `ab  cd` (two spaces). The rewrite was derived by describing the language in words first: "words separated by exactly one whitespace character, with one optional trailing whitespace character". The test strings in the example check that description against the original.

## Atomic groups and possessive quantifiers

An **atomic group** `(?>...)` matches its contents like an ordinary group, but once the group has matched, the engine discards every choice point inside it. If the rest of the pattern fails, the engine does not go back into the group to try a shorter match. A **possessive quantifier** is the same idea on a single item: `a++` means `(?>a+)`, `x*+` means `(?>x*)`, and `x{m,n}+` means `(?>x{m,n})`.

Removing the choice points removes the exponential tree. `^(?>a+)+$` takes all the `a` characters in the first step, and the outer `+` cannot give any back, so when `b` fails the match fails at once.

Atomic matching changes what a pattern matches, not just how fast:

```python
re.search(r'a+ab',    'aaab')   # matches: a+ gives one 'a' back to the literal 'a'
re.search(r'(?>a+)ab', 'aaab')  # None: a+ keeps every 'a', so the literal 'a' has nothing left to match
```

Use atomic groups and possessive quantifiers only where giving characters back could never help the match, such as `^(?>\d+),` or `"(?>[^"\\]|\\.)*+"`. Adding them to a pattern without checking this turns it into a different pattern.

| Runtime | Atomic groups | Possessive quantifiers |
|---|---|---|
| Python `re` | 3.11 and later | 3.11 and later |
| JavaScript (V8 12.4 in Node.js 22) | no | no |
| Go `regexp` | no (not needed) | no (not needed) |

Python's documentation marks both as "Added in version 3.11". `safe-rewrite.py` uses both and asserts that they are linear on 500,000 characters. In JavaScript, `new RegExp('(?>a)')` throws `SyntaxError: Invalid regular expression: /(?>a)/: Invalid group` and `new RegExp('a++')` throws `Nothing to repeat`, and `safe-rewrite.mjs` asserts both. Node.js 22 has neither, so write patterns that do not need them.

JavaScript has a well-known substitute. A lookahead is atomic, because the engine does not backtrack into a lookahead after it succeeds, and a backreference can then consume exactly the captured text:

```js
/^(?:(?=(a+))\1)+$/   // behaves like /^(?>a+)+$/
```

This works, at the cost of a capture group per emulated atomic group, which changes group numbering. `safe-rewrite.mjs` asserts that it is linear on 500,000 characters.

## In code

All the examples use the standard library only. `blowup` and `safe-rewrite` are in all three languages. `trace` is shown above.

<!-- example:text/07-catastrophic-backtracking/safe-rewrite.mjs -->
**Node.js** (`safe-rewrite.mjs`)

```js
// Rewrite dangerous patterns so they accept the same strings, and check that the rewrites stay fast.
import assert from 'node:assert/strict';

// Best of `runs` runs, in milliseconds, so one garbage collection pause does not decide an assertion.
const time = (fn, runs = 1) => {
  let best = Infinity;
  for (let i = 0; i < runs; i++) {
    const t = performance.now();
    fn();
    best = Math.min(best, performance.now() - t);
  }
  return best;
};

// Each pair is [dangerous, safe]. The safe pattern has exactly one way to match any string.
const pairs = [
  // (a+)+ can split a run of a's in 2^(n-1) ways. a+ has one.
  { bad: /^(a+)+$/, good: /^a+$/, hostile: (n) => 'a'.repeat(n) + 'b', strings: ['', 'a', 'aaa', 'ab', 'ba', 'aab', 'b'] },
  // Words with an optional single space: the space can be absent, so \w+ can split a word anywhere.
  // Rewrite: a word, then any number of (required separator, word), then an optional trailing space.
  {
    bad: /^(\w+\s?)*$/,
    good: /^(?:\w+(?:\s\w+)*\s?)?$/,
    hostile: (n) => 'a'.repeat(n) + '!',
    strings: ['', 'a', 'ab cd', 'ab cd ', 'ab  cd', ' ab', 'ab!', 'a b c d e', 'a_b 9', ' '],
  },
];

for (const { bad, good, hostile, strings } of pairs) {
  for (const s of strings) assert.equal(good.test(s), bad.test(s), `${good} and ${bad} disagree on ${JSON.stringify(s)}`);
  const slow = time(() => bad.test(hostile(21)));
  const fast = time(() => good.test(hostile(500_000)), 3);
  console.log(`${String(good).padEnd(24)} n=500000: ${fast.toFixed(1)} ms   (${String(bad)} at n=21: ${slow.toFixed(1)} ms)`);
  // The safe pattern handles an input 25,000 times longer in less time than the dangerous one needs at n=21.
  assert.ok(fast < slow, 'the rewrite should be faster on hostile input');
}

// Trailing whitespace: /\s+$/ restarts at every space of a long run. Starting only where a run begins is linear.
const oldTrim = /\s+$/;
const newTrim = /(?<!\s)\s+$/;
for (const s of ['', ' ', 'a', 'a ', 'a  b', 'a  b  ', '  x', ' \t\n']) assert.equal(newTrim.test(s), oldTrim.test(s));
const spaces = ' '.repeat(200_000) + 'x';
const oldMs = time(() => oldTrim.test(' '.repeat(4000) + 'x'));
const newMs = time(() => newTrim.test(spaces), 3);
console.log(`(?<!\\s)\\s+$ n=200000: ${newMs.toFixed(1)} ms   (\\s+$ at n=4000: ${oldMs.toFixed(1)} ms)`);
assert.ok(newMs < oldMs, 'the rewrite should beat the old pattern on a 50x longer input');

// JavaScript has no atomic groups and no possessive quantifiers.
assert.throws(() => new RegExp('(?>a+)b'), SyntaxError);
assert.throws(() => new RegExp('a++b'), SyntaxError);
// A lookahead is atomic, and a backreference then consumes what it captured: (?=(a+))\1 behaves like (?>a+).
const atomic = /^(?:(?=(a+))\1)+$/;
assert.equal(atomic.test('aaa'), true);
const atomicMs = time(() => assert.equal(atomic.test('a'.repeat(500_000) + 'b'), false), 3);
console.log(`^(?:(?=(a+))\\1)+$ n=500000: ${atomicMs.toFixed(1)} ms`);
assert.ok(atomicMs < oldMs, 'the atomic emulation should be linear');
console.log('ok');
```
<!-- /example:text/07-catastrophic-backtracking/safe-rewrite.mjs -->
<!-- example:text/07-catastrophic-backtracking/safe-rewrite.py -->
**Python** (`safe-rewrite.py`)

```python
# Rewrite dangerous patterns so they accept the same strings, and check that the rewrites stay fast.
import re
import time


def best_of(fn, runs=1):
    """Best of `runs` runs, in milliseconds, so one slow run does not decide an assertion."""
    best = float('inf')
    for _ in range(runs):
        t = time.perf_counter()
        fn()
        best = min(best, (time.perf_counter() - t) * 1000)
    return best


# Each pair is (dangerous, safe). The safe pattern has exactly one way to match any string.
pairs = [
    # (a+)+ can split a run of a's in 2^(n-1) ways. a+ has one.
    (r'^(a+)+$', r'^a+$', lambda n: 'a' * n + 'b', ['', 'a', 'aaa', 'ab', 'ba', 'aab', 'b']),
    # Words with an optional single space: the space can be absent, so \w+ can split a word anywhere.
    # Rewrite: a word, then any number of (required separator, word), then an optional trailing space.
    (r'^(\w+\s?)*$', r'^(?:\w+(?:\s\w+)*\s?)?$', lambda n: 'a' * n + '!',
     ['', 'a', 'ab cd', 'ab cd ', 'ab  cd', ' ab', 'ab!', 'a b c d e', 'a_b 9', ' ']),
]
for bad, good, hostile, strings in pairs:
    rb, rg = re.compile(bad), re.compile(good)
    for s in strings:
        assert bool(rg.search(s)) == bool(rb.search(s)), f'{good} and {bad} disagree on {s!r}'
    slow = best_of(lambda: rb.search(hostile(21)))
    fast = best_of(lambda: rg.search(hostile(500_000)), 3)
    print(f'{good:<24} n=500000: {fast:.1f} ms   ({bad} at n=21: {slow:.1f} ms)')
    # The safe pattern handles an input 25,000 times longer in less time than the dangerous one needs at n=21.
    assert fast < slow, 'the rewrite should be faster on hostile input'

# Trailing whitespace: \s+$ restarts at every space of a long run. Starting only where a run begins is linear.
old_trim, new_trim = re.compile(r'\s+$'), re.compile(r'(?<!\s)\s+$')
for s in ['', ' ', 'a', 'a ', 'a  b', 'a  b  ', '  x', ' \t\n']:
    assert bool(new_trim.search(s)) == bool(old_trim.search(s))
old_ms = best_of(lambda: old_trim.search(' ' * 4000 + 'x'))
new_ms = best_of(lambda: new_trim.search(' ' * 200_000 + 'x'), 3)
print(f'(?<!\\s)\\s+$ n=200000: {new_ms:.1f} ms   (\\s+$ at n=4000: {old_ms:.1f} ms)')
assert new_ms < old_ms, 'the rewrite should beat the old pattern on a 50x longer input'

# Python 3.11 added atomic groups (?>...) and possessive quantifiers a++ to re.
atomic, possessive = re.compile(r'^(?>a+)+$'), re.compile(r'^(?:a++)+$')
for rx in (atomic, possessive):
    assert rx.search('aaa') and not rx.search('aab')
    ms = best_of(lambda: rx.search('a' * 500_000 + 'b'), 3)
    print(f'{rx.pattern:<12} n=500000: {ms:.1f} ms')
    assert ms < old_ms, 'atomic and possessive forms should be linear'

# Atomic matching changes what matches: once a+ has taken every 'a', it never gives one back.
assert re.search(r'a+ab', 'aaab')
assert not re.search(r'(?>a+)ab', 'aaab')
assert not re.search(r'a++ab', 'aaab')
print('ok')
```
<!-- /example:text/07-catastrophic-backtracking/safe-rewrite.py -->
<!-- example:text/07-catastrophic-backtracking/safe-rewrite.go -->
**Go** (`safe-rewrite.go`)

```go
// Rewrite dangerous patterns so they accept the same strings, and see what RE2 refuses to compile.
package main

import (
	"fmt"
	"regexp"
	"strings"
	"time"
	"unicode"
)

func bestOf(runs int, fn func()) float64 {
	best := 1e18
	for i := 0; i < runs; i++ {
		start := time.Now()
		fn()
		if ms := float64(time.Since(start)) / float64(time.Millisecond); ms < best {
			best = ms
		}
	}
	return best
}

func check(ok bool, format string, args ...any) {
	if !ok {
		panic(fmt.Sprintf(format, args...))
	}
}

func main() {
	// Each pair is {dangerous in other engines, safe}. The safe pattern has exactly one way to match any string.
	pairs := []struct {
		bad, good string
		hostile   func(n int) string
		strings   []string
	}{
		// (a+)+ can split a run of a's in 2^(n-1) ways. a+ has one.
		{`^(a+)+$`, `^a+$`, func(n int) string { return strings.Repeat("a", n) + "b" },
			[]string{"", "a", "aaa", "ab", "ba", "aab", "b"}},
		// Words with an optional single space: rewrite as a word, (separator, word)*, optional trailing space.
		{`^(\w+\s?)*$`, `^(?:\w+(?:\s\w+)*\s?)?$`, func(n int) string { return strings.Repeat("a", n) + "!" },
			[]string{"", "a", "ab cd", "ab cd ", "ab  cd", " ab", "ab!", "a b c d e", "a_b 9", " "}},
	}
	for _, p := range pairs {
		bad, good := regexp.MustCompile(p.bad), regexp.MustCompile(p.good)
		for _, s := range p.strings {
			check(good.MatchString(s) == bad.MatchString(s), "%s and %s disagree on %q", p.good, p.bad, s)
		}
		// RE2 is linear either way. The rewrite is still cheaper and portable to backtracking engines.
		text := p.hostile(500_000)
		ms := bestOf(3, func() { check(!good.MatchString(text), "%s must not match", p.good) })
		fmt.Printf("%-26s n=500000: %.1f ms\n", p.good, ms)
	}

	// Trailing whitespace without a regular expression: the standard library has a linear scan.
	oldTrim := regexp.MustCompile(`\s+$`)
	for _, s := range []string{"", " ", "a", "a ", "a  b", "a  b  ", "  x", " \t\n"} {
		hasTrailing := strings.TrimRightFunc(s, unicode.IsSpace) != s
		check(hasTrailing == oldTrim.MatchString(s), "trailing whitespace check disagrees on %q", s)
	}

	// RE2 accepts only syntax it can match in linear time. Each of these is a compile error.
	unsupported := map[string]string{
		"backreference": `(a)\1`,
		"lookahead":     `a(?=b)`,
		"lookbehind":    `(?<!a)b`,
		"atomic group":  `(?>a+)b`,
		"possessive":    `a++b`,
	}
	for name, pattern := range unsupported {
		_, err := regexp.Compile(pattern)
		check(err != nil, "%s (%s) should not compile in Go", name, pattern)
	}
	_, err := regexp.Compile(`(a)\1`)
	fmt.Println("regexp.Compile(`(a)\\1`):", err)
	fmt.Println("ok")
}
```
<!-- /example:text/07-catastrophic-backtracking/safe-rewrite.go -->

Sample output from one run:

```text
/^a+$/                   n=500000: 1.6 ms   (/^(a+)+$/ at n=21: 20.0 ms)
/^(?:\w+(?:\s\w+)*\s?)?$/ n=500000: 4.0 ms   (/^(\w+\s?)*$/ at n=21: 22.1 ms)
(?<!\s)\s+$ n=200000: 1.4 ms   (\s+$ at n=4000: 14.1 ms)
^(?:(?=(a+))\1)+$ n=500000: 1.0 ms
```

Differences between the languages that matter for this chapter:

- **Whitespace and word classes differ.** JavaScript `\s` matches Unicode whitespace (including U+00A0), and `\w` is ASCII only. Python `str` patterns make both Unicode-aware (`re.ASCII` restricts them). Go's `\s` and `\w` are ASCII only. A pattern that is equivalent in one language may not be equivalent in another, so test the rewrite in the language that runs it. The example strings are ASCII, so the three files agree.
- **Go needs no safe rewrite for safety, and the rewrite is still worth having.** The original patterns are linear in Go. The rewrites matter when the pattern moves to another engine, when a colleague copies it into Node.js, and for the smaller constant factor.
- **Go has no lookbehind,** so the whitespace trim uses `strings.TrimRightFunc` instead of `(?<!\s)\s+$`.
- **`$` in Python also matches before a final newline.** `re.search(r'^a+$', 'aaa\n')` matches. Use `re.fullmatch` or `\Z` when the string must end exactly at the end. JavaScript's `$` does not do this without the `m` flag.

## Timeouts and limits: what is possible

Three facts frame the options:

1. **Node.js has no regular expression timeout.** There is no option on `RegExp`, and the match runs to completion on the calling thread, which blocks the event loop for all other requests.
2. **Python's `re` has no timeout argument.** A match runs inside one call without releasing the global interpreter lock, so other threads of the process stall while it runs.
3. **Go's `regexp` needs no timeout for correctness.** It cannot be made to run for exponential time. Its cost is still proportional to the input, so length limits still apply.

### Limit the input first

The cheapest defense works in every language: **check the length before you match**. Use the real maximum of the field (a user name, an email address, a header line, a URL) and reject anything longer with `400` or `413`. A quadratic pattern at 200 characters takes microseconds. Decide the limit from the data, then measure the worst case at the limit with the doubling test. The Stack Overflow pattern was harmless on a normal line and fatal on 20,000 characters of whitespace. HTTP servers limit header size and body size for this reason: see Node's `--max-http-header-size` (default 16 KiB), which bounds what reaches your patterns.

### Node.js: vm timeout or a worker thread

[`timeout.mjs`](examples/07-catastrophic-backtracking/timeout.mjs) shows the two mechanisms that actually stop a running match, and asserts that both stop a 60-character attack (which needs about 2^60 steps) after about 100 ms:

<!-- example:text/07-catastrophic-backtracking/timeout.mjs -->
**Node.js** (`timeout.mjs`)

```js
// Node.js has no regular expression timeout. Two ways to stop a match that runs too long.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { Worker } from 'node:worker_threads';

const hostile = 'a'.repeat(60) + 'b'; // /^(a+)+$/ needs about 2^60 steps on this input
const LIMIT_MS = 100;
const NORMAL_MS = 10_000; // a normal match gets a generous limit: a busy machine can take long to start a worker

// 1. vm: run the match inside a script with a timeout. V8 interrupts the running regular expression.
//    Same thread, so it costs a script compile per call. The vm module is not a security boundary.
function testWithVm(source, input, timeout = LIMIT_MS) {
  return vm.runInNewContext('new RegExp(source).test(input)', { source, input }, { timeout });
}
let start = performance.now();
assert.throws(() => testWithVm('^(a+)+$', hostile), { code: 'ERR_SCRIPT_EXECUTION_TIMEOUT' });
const vmMs = performance.now() - start;
assert.equal(testWithVm('^(a+)+$', 'aaa', NORMAL_MS), true); // a normal match still works
console.log(`vm timeout: stopped after ${vmMs.toFixed(0)} ms`);

// 2. Worker thread: the main thread stays responsive and terminates the worker when the time is up.
//    A worker costs tens of milliseconds to start, so keep it for rare, risky patterns (user-supplied ones).
function testWithWorker(source, input, limit = LIMIT_MS) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(
      `const { parentPort, workerData } = require('node:worker_threads');
       parentPort.postMessage(new RegExp(workerData.source).test(workerData.input));`,
      { eval: true, workerData: { source, input } },
    );
    const timer = setTimeout(() => worker.terminate().then(() => reject(new Error('regex timeout'))), limit);
    worker.once('message', (result) => { clearTimeout(timer); resolve(result); worker.terminate(); });
    worker.once('error', (err) => { clearTimeout(timer); reject(err); });
  });
}
start = performance.now();
await assert.rejects(testWithWorker('^(a+)+$', hostile), /regex timeout/);
const workerMs = performance.now() - start;
assert.equal(await testWithWorker('^(a+)+$', 'aaa', NORMAL_MS), true);
console.log(`worker timeout: stopped after ${workerMs.toFixed(0)} ms`);

// Both timers are lower bounds with scheduling slack, so assert only that the attack was cut off.
assert.ok(vmMs < 5000 && workerMs < 5000);
console.log('ok');
```
<!-- /example:text/07-catastrophic-backtracking/timeout.mjs -->

- **`vm.runInNewContext(code, context, { timeout })`** runs the match in a script with a deadline. V8 interrupts the running regular expression and Node.js throws `ERR_SCRIPT_EXECUTION_TIMEOUT`. It stays on the same thread and needs no worker, and each call compiles a script. The `vm` module is documented as not a security mechanism, and here it is used only for the timer. The pattern and the input must be passed into the script as values.
- **A worker thread** runs the match, and the main thread calls `worker.terminate()` at the deadline. The main thread's event loop stays responsive the whole time. Starting a worker costs tens of milliseconds and memory, so use it for rare and risky matches (patterns supplied by users), or keep a small pool of workers.

Other options that this chapter did not verify in a service:

- **Third-party RE2 bindings.** The `re2` package on npm (<https://github.com/uhop/node-re2>) wraps Google's RE2 and gives linear time with the same restrictions as Go. It is a native addon, so it adds a build step and a dependency. The examples in this repository use no dependencies, so it is not exercised here.
- **V8's experimental linear engine.** `node --enable-experimental-regexp-engine-on-excessive-backtracks file.js` makes V8 switch to a non-backtracking engine after 50,000 backtracks (`--regexp-backtracks-before-fallback` changes the number). On Node.js 22 with `/^(a+)+$/.test('a'.repeat(40) + 'b')` the flag returned `false` in about 80 ms including process startup. Limits: the flag is not allowed in `NODE_OPTIONS` (Node.js rejects it with `is not allowed in NODE_OPTIONS`), so it must be on the command line. According to the V8 blog post, the fallback does not apply to patterns that use backreferences, lookahead or lookbehind, large finite repetitions such as `a{200,500}`, or the `u` and `i` flags. The engine is documented as experimental.

### Python: a timer signal, a process, or the `regex` package

[`timeout.py`](examples/07-catastrophic-backtracking/timeout.py) uses `signal.setitimer` to raise an exception from inside a running match. The `re` engine checks for pending signals while it runs, so a `SIGALRM` handler that raises interrupts it. The example asserts that a 60-character attack is cut off after about 100 ms.

<!-- example:text/07-catastrophic-backtracking/timeout.py -->
**Python** (`timeout.py`)

```python
# Python's re module has no timeout argument. On Unix, a timer signal can interrupt a running match.
# The re engine checks for pending signals while it backtracks, so the handler runs and can raise.
import re
import signal
import time

hostile = 'a' * 60 + 'b'  # r'^(a+)+$' needs about 2^60 steps on this input
LIMIT_SECONDS = 0.1


class RegexTimeout(Exception):
    pass


def search_with_timeout(pattern, text, seconds=LIMIT_SECONDS):
    # signal.setitimer works only in the main thread of a Unix process (not on Windows).
    def on_alarm(signum, frame):
        raise RegexTimeout()

    previous = signal.signal(signal.SIGALRM, on_alarm)
    signal.setitimer(signal.ITIMER_REAL, seconds)
    try:
        return re.search(pattern, text)
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)  # always cancel the timer
        signal.signal(signal.SIGALRM, previous)


start = time.perf_counter()
try:
    search_with_timeout(r'^(a+)+$', hostile)
    raise AssertionError('the match should have been interrupted')
except RegexTimeout:
    elapsed = (time.perf_counter() - start) * 1000
print(f'signal timeout: stopped after {elapsed:.0f} ms')
assert elapsed < 5000  # a lower bound of 100 ms plus scheduling slack, but nowhere near 2^60 steps

assert search_with_timeout(r'^(a+)+$', 'aaa', 10) is not None  # a normal match still works
print('ok')
```
<!-- /example:text/07-catastrophic-backtracking/timeout.py -->

Limits of this approach: signals exist only on Unix, and handlers run only in the main thread, so it does not work in worker threads of a web server or on Windows. Alternatives:

- **A separate process** (`multiprocessing` or `concurrent.futures.ProcessPoolExecutor`) and `process.terminate()` after a deadline. It works everywhere and costs process start-up and data copying.
- **The third-party `regex` package** (<https://pypi.org/project/regex/>) accepts a `timeout` argument, for example `regex.match(pattern, text, timeout=0.1)`. In a check with version 2026.9.10, a 100 ms timeout on the 40-character attack raised `TimeoutError`. It is a separate dependency, and its syntax is a superset of `re`'s with a few differences.

### Go: limits, not timeouts

Go cannot interrupt a goroutine from outside, and it does not need to for regular expressions, because the running time is bounded by `pattern size × input length`. Bound both: limit the input length as above, and limit the pattern size if users supply patterns (the library already caps repeat counts).

### User-supplied patterns

If users can submit a regular expression (a search filter, a log query), treat the pattern itself as hostile, not just the input.

*Figure: choosing how to run a pattern that meets untrusted input.*

```mermaid
flowchart TD
    A["Who writes the pattern?"] -- "users" --> B["Use RE2 semantics:<br>Go regexp, or RE2 bindings"]
    A -- "your code" --> C["Is the input bounded?"]
    C -- "no" --> D["Add a length limit"]
    D --> E["Does the pattern pass<br>the doubling test?"]
    C -- "yes" --> E
    E -- "no" --> F["Rewrite, or use<br>atomic groups or RE2"]
    E -- "yes" --> G["Ship, and add a timeout<br>for defense in depth"]
```

A backtracking engine cannot safely run a pattern that a stranger wrote. Use an RE2 engine, or run the match in a process that you can kill and that has a CPU limit. Where patterns must be escaped into a larger pattern instead, escape them: Python has `re.escape`, and Node.js 22 has no built-in (`RegExp.escape` is not available in V8 12.4), so write the escape function once and test it.

## Failure modes

| Symptom | Cause | Fix |
|---|---|---|
| One Node.js process at 100% of a core, event loop lag grows, all endpoints slow, the health check times out | A regular expression on the main thread is backtracking on one request's input | Find the pattern with a CPU profile (`node --cpu-prof`). Limit the input length. Rewrite the pattern. Add a timeout through `vm` or a worker thread |
| Gunicorn logs `[CRITICAL] WORKER TIMEOUT (pid:NNN)` and restarts the same worker again and again | A request whose input triggers a slow `re` match outlives the worker timeout. The retry or the same client sends it again | Limit the input. Rewrite the pattern. Return `400` before matching. A restart does not help, because the next request is the same |
| The whole site goes down while one page is slow (Stack Overflow, 2016) | The load balancer health check requests the page that runs the slow pattern, so it marks every server unhealthy | Use a health check that does not run application logic on user data. Bound the work done per page |
| All requests return `502` after a rule or configuration deploy (Cloudflare, 2019) | A new pattern is expensive on ordinary traffic. Tests check matches, not CPU | Add a CPU or time budget to the tests of each pattern. Roll out to a small share first. Keep a way to disable a component without a deploy |
| CPU usage is high and a match takes seconds only on certain inputs | A polynomial pattern (`\s+$`, `.*.*x`) on a long input | Doubling test at the real maximum length. Use string functions for trimming. Use a negated class instead of `.*` |
| `SyntaxError: Invalid regular expression: /(?>a)/: Invalid group` in Node.js | Atomic groups do not exist in JavaScript | Use the lookahead and backreference substitute, or rewrite the pattern so it is unambiguous |
| `re.error: multiple repeat` for `a++` on Python 3.10 or older | Possessive quantifiers need Python 3.11 | Upgrade, or use `(?=(a+))\1` |
| Go: `error parsing regexp: invalid escape sequence` for `\1` | RE2 has no backreferences | Restructure the match, or use a parser. A backtracking library is then your responsibility |
| A pattern passes all unit tests and is slow only in production | The tests use short, successful inputs | Add failing inputs of the maximum length to the tests: repeated piece plus one bad character |
| `ERR_SCRIPT_EXECUTION_TIMEOUT` from `vm` in logs | The timeout worked, and the pattern is still wrong | Treat it as a defect report: log the pattern and the input length, and fix the pattern |

## Production checklist

- Every pattern that meets untrusted input has a maximum input length, enforced before the match. Limits come from the real field maximum, not from a round number.
- Every such pattern passes a doubling test with attack strings at the maximum length (`n` repeated units plus one character that cannot match). The test runs in CI and fails when time more than triples for twice the input.
- No nested quantifiers with an ambiguous body, no overlapping alternation branches, no adjacent overlapping quantifiers. Review new patterns for these with the six questions above.
- Trimming, splitting, prefix and suffix tests use string functions, not regular expressions.
- Patterns written by users run in an RE2-class engine (Go `regexp`, RE2 bindings) or in a killable process, never in V8's or Python's `re` on the request thread.
- Node.js: matches on untrusted input with a risky pattern use `vm` with `timeout` or a worker thread with `terminate()`. Python: the main thread uses a `setitimer` handler, or a separate process, or the `regex` package's `timeout`.
- Lazy quantifiers are not treated as a fix.
- Atomic groups and possessive quantifiers appear only after checking that they do not change what matches. Python 3.11+ only.
- Health checks do not execute code that depends on user-supplied data.
- Service dashboards include event loop lag (Node.js) or worker timeout counts (Python), so a backtracking request is visible as a metric, not only as an outage.
- New rule or pattern deployments have a staged rollout and a kill switch that works without a deploy.

## Exercises

1. **Run the attack.** Run `node curriculum/text/examples/07-catastrophic-backtracking/blowup.mjs` and the Python version. Add `n=24` to the sizes and check that time grows about 8 times from `n=21`. Do not go above 25 in Python.
2. **Count it.** Write a counting matcher like `trace.py` for `^(a|a)*b`, with two branches that both match `a`. Predict the number of attempts for the input `aaac`, then run it and compare.
3. **Fix a pattern.** The pattern `^(\d+\.?)+$` is meant to match `1.2.3`. Show that it is exponential on `'1' * 25 + 'x'`, write an equivalent unambiguous pattern, and use the comparison approach of `safe-rewrite.mjs` to show that both accept the same strings on at least ten test strings.
4. **Doubling test.** Write a function `assertLinearish(regex, makeAttack)` in Node.js or Python that runs the pattern at `n` and `2n`, repeats until `n` reaches a cost of about 10 ms, and throws if the time for `2n` is more than 3 times the time for `n`. Check it against `^(a+)+$` (must throw) and `^a+$` (must pass). Choose how to deal with timer noise and explain your choice.
5. **Cut the attack off.** Use the `vm` timeout from `timeout.mjs` to build `safeTest(pattern, input, ms)` that returns `true`, `false` or `'timeout'`. Measure how much overhead the `vm` approach adds for a normal match compared with a plain `RegExp.test`, and state at what request rate it would matter.
6. **Read an incident.** Read the appendix of the Cloudflare postmortem. Build a counting matcher for `.*.*=.*;` like `trace.mjs`, and check that the number of steps for `x=` followed by `n` copies of `x` grows as the postmortem's chart does (5,353 steps at `n=20` by its count, which may differ from yours because you count different events).

Lessons that practice the surrounding skills: [07.05 Untrusted input](../../tracks/node/07-security/05-untrusted-input/README.md) covers limits at trust boundaries.

## Check yourself

<details>
<summary>Why is a failing match slower than a successful one for <code>^(a+)+$</code>?</summary>

A successful match stops at the first way of dividing the text between the groups that works, and for all `a` characters the first way works. A failing match must show that no way works, so the engine tries every way. The number of ways is exponential in the input length.
</details>

<details>
<summary>Why does adding <code>?</code> to make <code>.*</code> lazy not fix <code>.*.*=.*;</code>?</summary>

Laziness changes the order in which the engine tries the divisions of the text, not the set of divisions. When the match fails, every division is still tried. Cloudflare's postmortem measured 555 steps for `x=x` with both the greedy and the lazy form.
</details>

<details>
<summary>Why can Go's <code>regexp</code> not be attacked with <code>(a+)+</code>, and what does it lose?</summary>

It tracks the set of reachable pattern positions instead of trying one path at a time, so it does at most one step per pattern position for each input character, and the number of ways to reach a position does not matter. Only features that a finite automaton can express are possible, so backreferences, lookahead, lookbehind, atomic groups and possessive quantifiers are compile errors.
</details>

<details>
<summary>The Stack Overflow pattern was not exponential. Why did it still take the site down?</summary>

`\s+$` searched through a string is quadratic: with 20,000 spaces the engine made about 200 million character checks. The run was on the home page, each home page view paid the cost, and the load balancer's health check also requested the home page, so every server was removed from rotation.
</details>

<details>
<summary>Does Python's <code>a++</code> do the same as JavaScript's?</summary>

JavaScript rejects it with `SyntaxError: Nothing to repeat`. In Python 3.11 and later it is a possessive quantifier, equivalent to `(?>a+)`: it takes every `a` and never gives one back. In Python 3.10 and earlier it is an error.
</details>

<details>
<summary>How can you stop a regular expression that is already running in Node.js?</summary>

Run it through `vm.runInNewContext` with the `timeout` option, or run it in a worker thread and call `worker.terminate()` at the deadline. A timer on the main thread cannot fire while the match blocks the event loop.
</details>

<details>
<summary>A pattern changes from <code>a+ab</code> to <code>(?&gt;a+)ab</code> and becomes faster. What else changed?</summary>

The language it matches. `a+ab` matches `aaab` by giving one `a` back to the literal `a`. With the atomic group the `a+` keeps all of them, so the literal `a` has nothing left and the match fails.
</details>

## References

Specifications and documentation:

- ECMA-262, pattern semantics (`RegExp`): <https://tc39.es/ecma262/#sec-regexp-regular-expression-objects>
- Python `re` module, including atomic groups and possessive quantifiers (added in 3.11): <https://docs.python.org/3/library/re.html>
- Python `signal` module, `setitimer`: <https://docs.python.org/3/library/signal.html>
- Go `regexp` package, which states the linear-time guarantee: <https://pkg.go.dev/regexp> and the supported syntax at <https://pkg.go.dev/regexp/syntax>
- RE2 syntax, with the features it does not support: <https://github.com/google/re2/wiki/Syntax>
- Node.js `vm` module, `timeout` option: <https://nodejs.org/docs/latest-v22.x/api/vm.html>
- Node.js `worker_threads`, `worker.terminate()`: <https://nodejs.org/docs/latest-v22.x/api/worker_threads.html>
- V8, "An additional non-backtracking RegExp engine": <https://v8.dev/blog/non-backtracking-regexp>
- Python `regex` package: <https://pypi.org/project/regex/>
- Node.js RE2 bindings: <https://github.com/uhop/node-re2>

Incidents:

- Stack Overflow, "Outage Postmortem, July 20, 2016": <https://stackstatus.tumblr.com/post/147710624694/outage-postmortem-july-20-2016>
- Cloudflare, "Details of the Cloudflare outage on July 2, 2019": <https://blog.cloudflare.com/details-of-the-cloudflare-outage-on-july-2-2019/>

Articles:

- Russ Cox, "Regular Expression Matching Can Be Simple And Fast": <https://swtch.com/~rsc/regexp/regexp1.html>
- OWASP, "Regular expression Denial of Service": <https://owasp.org/www-community/attacks/Regular_expression_Denial_of_Service_-_ReDoS>
- Jan Goyvaerts, "Runaway Regular Expressions: Catastrophic Backtracking": <https://www.regular-expressions.info/catastrophic.html>
- Jan Goyvaerts, "Atomic Grouping": <https://www.regular-expressions.info/atomic.html>
