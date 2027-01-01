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
