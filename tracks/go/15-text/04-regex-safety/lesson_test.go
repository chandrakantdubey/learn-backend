package lesson

import (
	"errors"
	"fmt"
	"reflect"
	"regexp"
	"sort"
	"strings"
	"testing"
	"time"
)

func summary(t *testing.T, pattern string) []string {
	t.Helper()
	findings, err := Analyze(pattern)
	if err != nil {
		t.Fatalf("Analyze(%q): %v", pattern, err)
	}
	out := []string{}
	for _, f := range findings {
		out = append(out, fmt.Sprintf("%s@%d", f.Kind, f.Position))
	}
	return out
}

func expect(t *testing.T, pattern string, want ...string) {
	t.Helper()
	if want == nil {
		want = []string{}
	}
	if got := summary(t, pattern); !reflect.DeepEqual(got, want) {
		t.Errorf("Analyze(%q): got %v, want %v", pattern, got, want)
	}
}

// ---- Analyze: what gets flagged ---------------------------------------

func TestSafePatternsHaveNoFindings(t *testing.T) {
	for _, p := range []string{
		"", "abc", "^a+$", "(ab)*", "(ab+)*", "(a|b)*", "(a|b)*c", "(a+)?", "(a+){3}", "a*b*a*",
		`\d{3}-\d{4}`, `\d+\.\d+`, `(\d+,)*\d+`, `^[a-z]+@[a-z]+\.[a-z]{2,}$`,
		`(?:\w+\s)*\w*`, "x{2,}y", `\d*\D*`, `\w*\s*`, "[a-c]*[d-f]*", "[^a]*a*", "a{2,3}a{2,3}",
		"a{,3}", "a{x", "(a|b|c)+", "(a|bc)+",
	} {
		expect(t, p)
	}
}

func TestNestedQuantifier(t *testing.T) {
	expect(t, "(a+)+", "nested-quantifier@4")
	expect(t, "(a*)*", "nested-quantifier@4")
	expect(t, "(.*)*", "nested-quantifier@4")
	expect(t, `(\w+\s?)*`, "nested-quantifier@8")
	expect(t, "(a+){2,}", "nested-quantifier@4")
	expect(t, "(?:a+)+", "nested-quantifier@6")
	expect(t, `([a-z]+\d*)+`, "nested-quantifier@11")
	expect(t, `^(\s*\w+\s*)+$`, "nested-quantifier@12")
	expect(t, `^(.*,)*$`, "nested-quantifier@6")
}

func TestEveryEnclosingRepeatIsReported(t *testing.T) {
	expect(t, "((a+)+)+", "nested-quantifier@5", "nested-quantifier@7")
}

func TestFindingsCarryAReason(t *testing.T) {
	findings, _ := Analyze("(a+)+")
	if len(findings) != 1 || findings[0].Kind != "nested-quantifier" || len(findings[0].Reason) <= 10 {
		t.Fatalf("got %+v", findings)
	}
}

func TestOverlappingAlternation(t *testing.T) {
	expect(t, "(a|a)*", "overlapping-alternation@5")
	expect(t, "(a|aa)+", "overlapping-alternation@6")
	expect(t, "(a|b|ab)*", "overlapping-alternation@8")
	expect(t, "(a|[ab])+", "overlapping-alternation@8")
	expect(t, `(?:x|\w)*`, "overlapping-alternation@8")
}

func TestDistinctAlternativesOrBoundedRepeatsAreSafe(t *testing.T) {
	expect(t, "(ab|cd)*")
	expect(t, "(a|a){2}")
	expect(t, "(a|a)?")
}

func TestAdjacentOverlap(t *testing.T) {
	expect(t, ".*.*", "adjacent-overlap@3")
	expect(t, "a*a*", "adjacent-overlap@3")
	expect(t, "x+x+y", "adjacent-overlap@3")
	expect(t, `\d+\d+`, "adjacent-overlap@5")
	expect(t, `\d+\d+\d+`, "adjacent-overlap@5", "adjacent-overlap@8")
	expect(t, "a{2,}a{2,}", "adjacent-overlap@6")
	expect(t, "[a-z]*[a-c]+", "adjacent-overlap@11")
	expect(t, ".*n*", "adjacent-overlap@3")
	expect(t, `.*\.*`, "adjacent-overlap@4")
}

func TestNotAdjacent(t *testing.T) {
	expect(t, "a*")
	expect(t, ".*,.*")
	expect(t, "a*a")
	expect(t, "a?a?")
}

func TestSeveralKindsSorted(t *testing.T) {
	expect(t, "(x+x+)+y", "adjacent-overlap@4", "nested-quantifier@6")
}

func TestClassesAreComparedByContents(t *testing.T) {
	expect(t, "[a-c]*[c-e]*", "adjacent-overlap@11")
	expect(t, "[^a]*[^b]*", "adjacent-overlap@9")
	expect(t, `\w*\W*`)
	expect(t, `\s*\S*`)
	expect(t, "[a-]*-*", "adjacent-overlap@6")
	expect(t, `[a\]b]*\]*`, "adjacent-overlap@9")
	expect(t, `[\d_]*\w*`, "adjacent-overlap@8")
	expect(t, "(é|è)*")
	expect(t, "(😀+)+", "nested-quantifier@4")
}

func TestPositionsCountRunes(t *testing.T) {
	expect(t, "😀😀(a+)+", "nested-quantifier@6")
}

// ---- Analyze: invalid syntax ------------------------------------------

func TestInvalidPatterns(t *testing.T) {
	cases := []struct {
		pattern string
		pos     int
	}{
		{"(", 1}, {"(a|b", 4}, {"a)", 1}, {"(a))", 3},
		{"*", 0}, {"a|*", 2}, {"(*)", 1}, {"a**", 2}, {"a+?", 2}, {"^*", 1}, {"a$+", 2}, {"{2}", 0}, {"a{2}{3}", 4},
		{`ab\`, 2}, {"[abc", 0}, {"x[a", 1}, {"(?=a)", 1}, {"(?", 1}, {"[z-a]", 1},
		{"😀😀*+", 3},
	}
	for _, c := range cases {
		_, err := Analyze(c.pattern)
		var pe *PatternError
		if !errors.As(err, &pe) {
			t.Errorf("%q: got %v, want *PatternError", c.pattern, err)
			continue
		}
		if pe.Pos != c.pos {
			t.Errorf("%q: position %d, want %d", c.pattern, pe.Pos, c.pos)
		}
		if !strings.HasSuffix(pe.Error(), fmt.Sprintf("position %d", c.pos)) {
			t.Errorf("%q: message %q must end with the position", c.pattern, pe.Error())
		}
	}
}

func TestBraceThatIsNotAQuantifierIsLiteral(t *testing.T) {
	expect(t, "{")
	expect(t, "a{1")
	expect(t, `\(a+\)+`)
	expect(t, "[(]a+[)]+")
}

func TestLargePatternsAreAnalyzedQuickly(t *testing.T) {
	start := time.Now()
	expect(t, strings.Repeat("ab*c?", 800))
	expect(t, strings.Repeat("(", 60)+"a"+strings.Repeat(")", 60))
	findings, err := Analyze(strings.Repeat("(a+)+", 300))
	if err != nil {
		t.Fatal(err)
	}
	n := 0
	for _, f := range findings {
		if f.Kind == "nested-quantifier" {
			n++
		}
	}
	if n != 300 {
		t.Errorf("got %d nested-quantifier findings, want 300", n)
	}
	if time.Since(start) > 3*time.Second {
		t.Errorf("analysis took %v", time.Since(start))
	}
}

// ---- Validate ---------------------------------------------------------

func check(t *testing.T, pattern, text string, max int, want Result) {
	t.Helper()
	got, err := Validate(pattern, text, max)
	if err != nil {
		t.Fatalf("Validate(%q): %v", pattern, err)
	}
	if got != want {
		t.Errorf("Validate(%q, %.20q, %d): got %+v, want %+v", pattern, text, max, got, want)
	}
}

func TestValidateMatchAndNoMatch(t *testing.T) {
	check(t, "^[a-z]+$", "hello", 1000, Result{true, ""})
	check(t, "^[a-z]+$", "Hello", 1000, Result{false, "no-match"})
	check(t, "ell", "hello", 1000, Result{true, ""})
}

func TestValidateTooLongCountsRunes(t *testing.T) {
	check(t, "^a+$", "aaaa", 4, Result{true, ""})
	check(t, "^a+$", "aaaaa", 4, Result{false, "too-long"})
	check(t, "^.+$", strings.Repeat("😀", 3), 3, Result{true, ""})
	check(t, "^.+$", strings.Repeat("😀", 4), 3, Result{false, "too-long"})
}

func TestValidateChecksLengthFirst(t *testing.T) {
	check(t, "^(a+)+$", strings.Repeat("a", 24)+"!", 10, Result{false, "too-long"})
	check(t, "(", strings.Repeat("x", 50), 10, Result{false, "too-long"})
	check(t, "^a+$", strings.Repeat("a", 2_000_000), 100, Result{false, "too-long"})
}

func TestValidateRefusesUnsafePatterns(t *testing.T) {
	bad := strings.Repeat("a", 24) + "!"
	check(t, "^(a+)+$", bad, 1000, Result{false, "unsafe-pattern"})
	check(t, "^(a|aa)+$", bad, 1000, Result{false, "unsafe-pattern"})
	check(t, ".*.*x", "abc", 1000, Result{false, "unsafe-pattern"})
}

func TestValidateInvalidPattern(t *testing.T) {
	_, err := Validate("(a", "a", 1000)
	var pe *PatternError
	if !errors.As(err, &pe) || pe.Pos != 2 {
		t.Fatalf("got %v, want *PatternError at 2", err)
	}
}

func TestValidateRejectsBadMaxLength(t *testing.T) {
	for _, bad := range []int{0, -1} {
		if _, err := Validate("a", "a", bad); err == nil {
			t.Errorf("maxLength %d: want an error", bad)
		}
	}
}

// ---- Rewrites ---------------------------------------------------------

type dangerous struct {
	pattern  string
	alphabet string
}

var dangerousPatterns = map[string]dangerous{
	"nested-plus":  {`^(a+)+$`, "ab"},
	"alternation":  {`^(a|aa)+$`, "ab"},
	"words":        {`^(\w+\s?)*$`, "a -"},
	"double-x":     {`^(x+x+)+y$`, "xy"},
	"padded-words": {`^(\s*\w+\s*)+$`, "a -"},
	"comma-lists":  {`^(.*,)*$`, "a,b"},
}

type longCase struct {
	text string
	want bool
}

var longCases = map[string][]longCase{
	"nested-plus":  {{strings.Repeat("a", 20000) + "!", false}, {strings.Repeat("a", 20000), true}},
	"alternation":  {{strings.Repeat("a", 20000) + "!", false}, {strings.Repeat("a", 20000), true}},
	"words":        {{strings.Repeat("ab ", 5000) + "!", false}, {strings.Repeat("ab ", 5000) + "x", true}},
	"double-x":     {{strings.Repeat("x", 20000), false}, {strings.Repeat("x", 20000) + "y", true}},
	"padded-words": {{strings.Repeat("a ", 10000) + "!", false}, {strings.Repeat("a ", 10000), true}},
	"comma-lists":  {{strings.Repeat("a,", 10000) + "\na", false}, {strings.Repeat("a,", 10000), true}},
}

func TestRewritesHaveOnePatternPerID(t *testing.T) {
	var got, want []string
	for id := range Rewrites() {
		got = append(got, id)
	}
	for id := range dangerousPatterns {
		want = append(want, id)
	}
	sort.Strings(got)
	sort.Strings(want)
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("ids: got %v, want %v", got, want)
	}
}

func TestRewrites(t *testing.T) {
	for id, d := range dangerousPatterns {
		t.Run(id, func(t *testing.T) {
			safe := Rewrites()[id]
			if findings, err := Analyze(d.pattern); err != nil || len(findings) == 0 {
				t.Fatalf("the checker must flag %s (err %v)", d.pattern, err)
			}
			if safe == d.pattern {
				t.Fatal("the rewrite must differ from the dangerous pattern")
			}
			if findings, err := Analyze(safe); err != nil || len(findings) != 0 {
				t.Fatalf("the rewrite %s must pass your own checker (%v, %v)", safe, findings, err)
			}
			original := regexp.MustCompile(d.pattern)
			rewrite := regexp.MustCompile(safe)
			level := []string{""}
			for length := 0; length <= 9; length++ {
				var next []string
				for _, prefix := range level {
					if original.MatchString(prefix) != rewrite.MatchString(prefix) {
						t.Fatalf("%q: original %v, rewrite %v", prefix, original.MatchString(prefix), rewrite.MatchString(prefix))
					}
					if length < 9 {
						for _, c := range d.alphabet {
							next = append(next, prefix+string(c))
						}
					}
				}
				level = next
			}
		})
	}
}

func TestRewritesAreFastOnLongInput(t *testing.T) {
	for id, cases := range longCases {
		t.Run(id, func(t *testing.T) {
			safe := Rewrites()[id]
			re, err := regexp.Compile(safe)
			if err != nil {
				t.Fatal(err)
			}
			done := make(chan []bool, 1)
			go func() {
				out := []bool{}
				for _, c := range cases {
					out = append(out, re.MatchString(c.text))
				}
				done <- out
			}()
			select {
			case got := <-done:
				for i, c := range cases {
					if got[i] != c.want {
						t.Errorf("case %d (%d bytes): got %v, want %v", i, len(c.text), got[i], c.want)
					}
				}
			case <-time.After(8 * time.Second):
				t.Fatalf("the rewrite %s did not finish on a 20000 character input", safe)
			}
		})
	}
}

func TestGoEngineIsLinearOnTheDangerousPatterns(t *testing.T) {
	// RE2 never backtracks, so even the patterns the checker flags finish quickly in Go.
	start := time.Now()
	re := regexp.MustCompile(`^(a+)+$`)
	if re.MatchString(strings.Repeat("a", 5000) + "!") {
		t.Fatal("unexpected match")
	}
	if time.Since(start) > 5*time.Second {
		t.Fatalf("took %v", time.Since(start))
	}
}
