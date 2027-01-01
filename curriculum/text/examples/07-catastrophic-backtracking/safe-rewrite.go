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
