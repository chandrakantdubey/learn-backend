package lesson

import (
	"errors"
	"math/rand"
	"regexp"
	"strings"
	"testing"
	"time"
)

func matches(t *testing.T, pattern, text string) bool {
	t.Helper()
	m, err := Compile(pattern)
	if err != nil {
		t.Fatalf("Compile(%q): %v", pattern, err)
	}
	return m.MatchString(text)
}

type tc struct {
	pattern, text string
	want          bool
}

func runCases(t *testing.T, cases []tc) {
	t.Helper()
	for _, c := range cases {
		if got := matches(t, c.pattern, c.text); got != c.want {
			t.Errorf("%q on %q: got %v, want %v", c.pattern, c.text, got, c.want)
		}
	}
}

func TestLiteralsMatchAnywhere(t *testing.T) {
	runCases(t, []tc{
		{"abc", "abc", true},
		{"abc", "xxabcxx", true},
		{"abc", "ab", false},
		{"abc", "acb", false},
	})
}

func TestEmptyPatternMatchesEverything(t *testing.T) {
	runCases(t, []tc{{"", "", true}, {"", "abc", true}})
}

func TestDot(t *testing.T) {
	runCases(t, []tc{
		{"a.c", "abc", true},
		{"a.c", "ac", false},
		{"a.c", "a\nc", false},
		{"^.$", "\U0001F600", true},
		{"^..$", "\U0001F600", false},
	})
}

func TestStarPlusQuestion(t *testing.T) {
	runCases(t, []tc{
		{"^ab*c$", "ac", true},
		{"^ab*c$", "abbbc", true},
		{"^ab+c$", "ac", false},
		{"^ab+c$", "abc", true},
		{"^ab?c$", "abc", true},
		{"^ab?c$", "abbc", false},
	})
}

func TestAlternationAndGroups(t *testing.T) {
	runCases(t, []tc{
		{"^ab|cd$", "abzz", true},
		{"^ab|cd$", "zzcd", true},
		{"^ab|cd$", "abcd", true},
		{"^(ab|cd)$", "abcd", false},
		{"^(ab|cd)$", "cd", true},
		{"^(a|b|c)+$", "abcabc", true},
		{"^(a|b|c)+$", "abxabc", false},
	})
}

func TestEmptyBranchesAndGroups(t *testing.T) {
	runCases(t, []tc{
		{"^a|$", "", true},
		{"^(|a)b$", "b", true},
		{"^(|a)b$", "ab", true},
		{"^()a$", "a", true},
		{"^a(b|)$", "a", true},
	})
}

func TestAnchors(t *testing.T) {
	runCases(t, []tc{
		{"^abc", "abcd", true},
		{"^abc", "xabc", false},
		{"abc$", "xabc", true},
		{"abc$", "abcx", false},
		{"^$", "", true},
		{"^$", "a", false},
		{"^$", "\n", false}, // no multiline mode
		{"a$", "a\n", false},
		{"a^b", "ab", false},
		{"a$b", "ab", false},
		{"(^a|b)c", "xbc", true},
		{"(^a|b)c", "xac", false},
	})
}

func TestEscapes(t *testing.T) {
	runCases(t, []tc{
		{`^a\.b$`, "a.b", true},
		{`^a\.b$`, "axb", false},
		{`^\*+$`, "***", true},
		{`^\(a\)$`, "(a)", true},
		{`^a\|b$`, "a|b", true},
		{`^a\|b$`, "a", false},
		{`^\\$`, `\`, true},
		{`\^a`, "x^a", true},
		{`a\$`, "a$", true},
		{`^\n$`, "n", true}, // an escaped letter is just that letter
	})
}

func TestRepeatedAndNestedGroups(t *testing.T) {
	runCases(t, []tc{
		{"^(ab)+$", "ababab", true},
		{"^(ab)+$", "ababa", false},
		{"^((a|b)c)*$", "acbcac", true},
		{"^(a*)*$", "aaaa", true},
		{"^(a*)+$", "", true},
		{"^(a?)*b$", "aab", true},
		{"^((a))$", "a", true},
	})
}

func TestMatcherIsReusable(t *testing.T) {
	m, err := Compile("^a+b$")
	if err != nil {
		t.Fatal(err)
	}
	for i, c := range []struct {
		text string
		want bool
	}{{"aab", true}, {"b", false}, {"aab", true}, {"aabb", false}} {
		if got := m.MatchString(c.text); got != c.want {
			t.Errorf("call %d on %q: got %v, want %v", i, c.text, got, c.want)
		}
	}
}

func TestSyntaxErrors(t *testing.T) {
	cases := []struct {
		pattern string
		pos     int
	}{
		{"*", 0}, {"?", 0}, {"+a", 0}, {"a|*", 2}, {"a|?b", 2}, {"(*)", 1},
		{"a**", 2}, {"a+?", 2}, {"^*", 1}, {"$+", 1},
		{"(a", 2}, {"((", 2}, {"(a|b", 4}, {"a)", 1}, {"(a))", 3}, {")", 0},
		{`\`, 0}, {`ab\`, 2},
		{"\U0001F600\U0001F600*+", 3}, // positions count runes, not bytes
	}
	for _, c := range cases {
		m, err := Compile(c.pattern)
		var pe *PatternError
		if !errors.As(err, &pe) {
			t.Errorf("Compile(%q): want *PatternError, got %v", c.pattern, err)
			continue
		}
		if m != nil {
			t.Errorf("Compile(%q): matcher must be nil on error", c.pattern)
		}
		if pe.Pos != c.pos {
			t.Errorf("Compile(%q): position %d, want %d", c.pattern, pe.Pos, c.pos)
		}
		if pe.Msg == "" || !strings.Contains(pe.Error(), pe.Msg) {
			t.Errorf("Compile(%q): Error() %q should contain Msg %q", c.pattern, pe.Error(), pe.Msg)
		}
	}
}

var patterns = []string{
	"a", "ab", "a*", "a+", "a?", "a*b", "a+b", "a?b", "^a*$", "^a+$", "^a?$",
	"a|b", "ab|cd", "^(a|b)*$", "^(a|b)+c$", "(ab)*", "(ab)+", "^(ab)*$", "^(ab|a)(bc|c)?$",
	".", "^.$", "^..$", ".*", "^.*$", "^.+$", "a.b", "a.*b", "^a.*b$", ".*a.*b.*",
	"(a*)*", "(a*)*b", "^(a*)*b$", "^(a*)+$", "(a|b*)*c", "^(a?)*a$", "^(a|aa)+$", "^(a+)+$",
	"(|a)b", "^(|a|b)+$", "()", "^()$", "a(b|)c",
	"^", "$", "^$", "^^a", "a$$", "a^b", "(^a)b", "a(b$)",
	`\.`, `\*`, `a\+b`, `\(a\)`, `\|`, `\\`, `\^`, `\$`, `^\.*$`,
	"x(a|b)*y", "(a|b)(c|d)(e|f)", "((a|b)(c|d))+", "(a(b(c)?)?)+",
	"ab*c?d+e", "(abc|abd)+x?", "a*a*a*b", "(a|b)*abb",
}

var inputs = []string{
	"", "a", "b", "c", "ab", "ba", "abc", "abd", "aab", "abb", "aaa", "aaab", "abab", "ababab",
	"abcabc", "cd", "abcd", "abbc", "xaby", "xaabby", "xy", "a.b", ".", "***", "(a)", "a|b", `\`,
	"^", "$", "a+b", "aabbaabb", "acbdce", "abcabd", "abcabdx", "bbbabb", "aXb", " ", "ab ab",
	"é", "aéb", "\U0001F600", "a\U0001F600b",
}

func TestAgreesWithRegexpOnTable(t *testing.T) {
	checked := 0
	for _, p := range patterns {
		builtin := regexp.MustCompile("(?s)" + p)
		m, err := Compile(p)
		if err != nil {
			t.Fatalf("Compile(%q): %v", p, err)
		}
		for _, s := range inputs {
			if got, want := m.MatchString(s), builtin.MatchString(s); got != want {
				t.Errorf("pattern %q on %q: got %v, want %v", p, s, got, want)
			}
			checked++
		}
	}
	if checked < 2000 {
		t.Fatalf("only %d pairs checked", checked)
	}
}

func TestAgreesWithRegexpOnRandomPatterns(t *testing.T) {
	rng := rand.New(rand.NewSource(12345))
	pick := func(list []string) string { return list[rng.Intn(len(list))] }
	quant := func() string { return pick([]string{"*", "+", "?"}) }
	literal := func() string { return pick([]string{"a", "b", "c", "."}) }
	var gen func(depth int) string
	gen = func(depth int) string {
		if depth == 0 {
			return literal()
		}
		switch rng.Intn(5) {
		case 0:
			return gen(depth-1) + gen(depth-1)
		case 1:
			return "(" + gen(depth-1) + "|" + gen(depth-1) + ")"
		case 2:
			return "(" + gen(depth-1) + ")" + quant()
		case 3:
			return literal() + quant()
		}
		return literal()
	}
	for n := 0; n < 300; n++ {
		p := gen(3)
		if rng.Float64() < 0.3 {
			p = "^" + p
		}
		if rng.Float64() < 0.3 {
			p += "$"
		}
		builtin := regexp.MustCompile("(?s)" + p)
		m, err := Compile(p)
		if err != nil {
			t.Fatalf("Compile(%q): %v", p, err)
		}
		for k := 0; k < 20; k++ {
			var sb strings.Builder
			for l := rng.Intn(9); l > 0; l-- {
				sb.WriteByte("abc"[rng.Intn(3)])
			}
			s := sb.String()
			if got, want := m.MatchString(s), builtin.MatchString(s); got != want {
				t.Fatalf("pattern %q on %q: got %v, want %v", p, s, got, want)
			}
		}
	}
}

func TestNestedStarOn5000CharactersIsFast(t *testing.T) {
	m, err := Compile("(a*)*b")
	if err != nil {
		t.Fatal(err)
	}
	start := time.Now()
	if m.MatchString(strings.Repeat("a", 5000)) {
		t.Error("(a*)*b must not match 5000 a characters")
	}
	if d := time.Since(start); d > 2*time.Second {
		t.Errorf("took %v", d)
	}
	if !m.MatchString(strings.Repeat("a", 5000) + "b") {
		t.Error("(a*)*b must match a...ab")
	}
}

func TestOtherBacktrackingBombsStayFast(t *testing.T) {
	a := strings.Repeat("a", 5000)
	cases := []tc{
		{"^(a+)+$", a + "!", false},
		{"^(a|aa)+$", a + "b", false},
		{"^(a|a)*$", a + "b", false},
		{"(x+x+)+y", strings.Repeat("x", 5000), false},
		{"^(a?)*a$", a, true},
	}
	start := time.Now()
	runCases(t, cases)
	if d := time.Since(start); d > 5*time.Second {
		t.Errorf("took %v", d)
	}
}
