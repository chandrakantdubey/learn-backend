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
