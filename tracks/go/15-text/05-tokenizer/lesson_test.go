package lesson

import (
	"errors"
	"fmt"
	"reflect"
	"regexp"
	"strings"
	"testing"
)

type tok struct {
	typ    string
	value  any
	offset int
	line   int
	column int
}

func tokens(t *testing.T, src string) []Token {
	t.Helper()
	got, err := Tokenize(src)
	if err != nil {
		t.Fatalf("Tokenize(%q): %v", src, err)
	}
	if len(got) == 0 || got[len(got)-1].Type != "eof" {
		t.Fatalf("Tokenize(%q): the last token must be eof, got %v", src, got)
	}
	return got
}

func summary(t *testing.T, src string) string {
	t.Helper()
	var parts []string
	for _, tk := range tokens(t, src) {
		parts = append(parts, fmt.Sprintf("%s:%v", tk.Type, tk.Value))
	}
	return strings.Join(parts, " ")
}

func TestTokensCarryPositions(t *testing.T) {
	got := tokens(t, `status = "open"`)
	want := []tok{
		{"ident", "status", 0, 1, 1},
		{"op", "=", 7, 1, 8},
		{"string", "open", 9, 1, 10},
		{"eof", nil, 15, 1, 16},
	}
	if len(got) != len(want) {
		t.Fatalf("got %d tokens, want %d: %v", len(got), len(want), got)
	}
	for i, w := range want {
		g := got[i]
		if g.Type != w.typ || g.Value != w.value || g.Offset != w.offset || g.Line != w.line || g.Column != w.column {
			t.Errorf("token %d: got %+v, want %+v", i, g, w)
		}
	}
}

func TestEveryKindOfToken(t *testing.T) {
	got := summary(t, `a.b != 1.5 and not x in [true, null, -3] or (y <= 2)`)
	want := "ident:a.b op:!= number:1.5 keyword:and keyword:not ident:x keyword:in punct:[ keyword:true punct:, " +
		"keyword:null punct:, number:-3 punct:] keyword:or punct:( ident:y op:<= number:2 punct:) eof:<nil>"
	if got != want {
		t.Errorf("got  %s\nwant %s", got, want)
	}
	got = summary(t, `< <= > >= = !=`)
	want = "op:< op:<= op:> op:>= op:= op:!= eof:<nil>"
	if got != want {
		t.Errorf("got %s, want %s", got, want)
	}
}

func TestNumbersAreFloat64(t *testing.T) {
	got := tokens(t, `0 7 -12 3.25 0.5 -0.5`)
	want := []float64{0, 7, -12, 3.25, 0.5, -0.5}
	for i, w := range want {
		if v, ok := got[i].Value.(float64); !ok || v != w {
			t.Errorf("token %d: got %#v, want float64 %v", i, got[i].Value, w)
		}
	}
}

func TestEmptyAndWhitespaceOnly(t *testing.T) {
	got := tokens(t, "")
	if len(got) != 1 || got[0].Offset != 0 || got[0].Line != 1 || got[0].Column != 1 || got[0].Value != nil {
		t.Errorf("empty input: got %+v", got)
	}
	got = tokens(t, "  \n ")
	if len(got) != 1 || got[0].Offset != 4 || got[0].Line != 2 || got[0].Column != 2 {
		t.Errorf("whitespace input: got %+v", got)
	}
}

func TestLineAndColumnRestartAfterNewline(t *testing.T) {
	got := tokens(t, "a = 1\n  and b = 2")
	for _, tk := range got {
		if tk.Value == "and" && (tk.Offset != 8 || tk.Line != 2 || tk.Column != 3) {
			t.Errorf("and: got %+v", tk)
		}
	}
	two := got[len(got)-2]
	if two.Value != 2.0 || two.Offset != 16 || two.Line != 2 || two.Column != 11 {
		t.Errorf("last number: got %+v", two)
	}
}

func TestOffsetsCountCodePoints(t *testing.T) {
	got := tokens(t, "name = \"\U0001F600\" and x")
	if got[2].Value != "\U0001F600" {
		t.Errorf("string value: got %q", got[2].Value)
	}
	if got[3].Value != "and" || got[3].Offset != 11 || got[3].Column != 12 {
		t.Errorf("and: got %+v, want offset 11 column 12", got[3])
	}
}

func TestStringEscapes(t *testing.T) {
	cases := []struct{ src, want string }{
		{`"a\"b\\c\n\t\r\b\f\/"`, "a\"b\\c\n\t\r\b\f/"},
		{`"\u0041\u00e9"`, "A\u00e9"},
		{`"\ud83d\ude00"`, "\U0001F600"},
		{`""`, ""},
		{"\"tab\there\"", "tab\there"},
	}
	for _, c := range cases {
		got := tokens(t, c.src)[0]
		if got.Type != "string" || got.Value != c.want {
			t.Errorf("%s: got %#v, want %q", c.src, got.Value, c.want)
		}
	}
}

func TestKeywordsAreWholeWords(t *testing.T) {
	got := summary(t, `android order in_stock nullable truely a.b.c _x1 true.x`)
	want := "ident:android ident:order ident:in_stock ident:nullable ident:truely ident:a.b.c ident:_x1 ident:true.x eof:<nil>"
	if got != want {
		t.Errorf("got  %s\nwant %s", got, want)
	}
	if got := summary(t, "AND"); got != "ident:AND eof:<nil>" {
		t.Errorf("keywords are lower case only, got %s", got)
	}
}

type errCase struct {
	src      string
	fragment string
	line     int
	column   int
}

func checkError(t *testing.T, name string, err error, c errCase) {
	t.Helper()
	var fe *FilterError
	if !errors.As(err, &fe) {
		t.Errorf("%s %q: want *FilterError, got %v", name, c.src, err)
		return
	}
	if !strings.Contains(fe.Error(), c.fragment) {
		t.Errorf("%s %q: message %q should mention %q", name, c.src, fe.Error(), c.fragment)
	}
	if fe.Line != c.line || fe.Column != c.column {
		t.Errorf("%s %q: got line %d column %d, want line %d column %d", name, c.src, fe.Line, fe.Column, c.line, c.column)
	}
	suffix := fmt.Sprintf("at line %d column %d", c.line, c.column)
	if !strings.HasSuffix(fe.Error(), suffix) {
		t.Errorf("%s %q: message %q should end with %q", name, c.src, fe.Error(), suffix)
	}
}

func TestTokenizeErrors(t *testing.T) {
	cases := []errCase{
		{"a = #", "unexpected character '#'", 1, 5},
		{`a = "abc`, "unterminated string", 1, 5},
		{"a = \"ab\nc\"", "unterminated string", 1, 5},
		{`a = "abc\`, "unterminated string", 1, 5},
		{`a = "x\q"`, `invalid escape \q`, 1, 7},
		{`a = "\u12G4"`, `invalid \u escape`, 1, 6},
		{`a = "\u12"`, `invalid \u escape`, 1, 6},
		{`"\ud83d"`, `invalid \u escape`, 1, 2},
		{`"\ude00"`, `invalid \u escape`, 1, 2},
		{"a = 01", "invalid number", 1, 5},
		{"a = 1.", "invalid number", 1, 5},
		{"a = 1.2.3", "invalid number", 1, 5},
		{"a = 12abc", "invalid number", 1, 5},
		{"a = -", "unexpected character '-'", 1, 5},
		{"a = - 1", "unexpected character '-'", 1, 5},
		{"a! 1", "unexpected character '!'", 1, 2},
		{"a..b = 1", "invalid identifier", 1, 1},
		{"x and a. = 1", "invalid identifier", 1, 7},
		{"a.1 = 1", "invalid identifier", 1, 1},
		{"caf\u00e9 = 1", "unexpected character '\u00e9'", 1, 4},
		{"a = 1\n and b = @", "unexpected character '@'", 2, 10},
		{"\U0001F600 = 1", "unexpected character '\U0001F600'", 1, 1},
	}
	for _, c := range cases {
		got, err := Tokenize(c.src)
		if err == nil {
			t.Errorf("Tokenize(%q) should fail, got %v", c.src, got)
			continue
		}
		checkError(t, "Tokenize", err, c)
	}
}

func TestFilterErrorFields(t *testing.T) {
	_, err := Tokenize("a = 1\n and b = @")
	var fe *FilterError
	if !errors.As(err, &fe) {
		t.Fatalf("want *FilterError, got %v", err)
	}
	if fe.Offset != 15 {
		t.Errorf("offset: got %d, want 15", fe.Offset)
	}
	if want := "unexpected character '@' at line 2 column 10"; fe.Error() != want {
		t.Errorf("got %q, want %q", fe.Error(), want)
	}
	if fe.Msg != "unexpected character '@'" {
		t.Errorf("Msg should hold the problem without the position, got %q", fe.Msg)
	}
}

// ---- parser ----

func cmp(field, op string, value any) *Node {
	return &Node{Kind: "cmp", Field: field, Op: op, Value: value}
}
func and(l, r *Node) *Node { return &Node{Kind: "and", Left: l, Right: r} }
func or(l, r *Node) *Node  { return &Node{Kind: "or", Left: l, Right: r} }
func not(o *Node) *Node    { return &Node{Kind: "not", Operand: o} }
func in(field string, values ...any) *Node {
	return &Node{Kind: "in", Field: field, Values: values}
}

func same(a, b *Node) bool {
	if a == nil || b == nil {
		return a == b
	}
	if a.Kind != b.Kind || a.Field != b.Field || a.Op != b.Op || !reflect.DeepEqual(a.Value, b.Value) {
		return false
	}
	if len(a.Values) != len(b.Values) || (len(a.Values) > 0 && !reflect.DeepEqual(a.Values, b.Values)) {
		return false
	}
	return same(a.Left, b.Left) && same(a.Right, b.Right) && same(a.Operand, b.Operand)
}

func show(n *Node) string {
	if n == nil {
		return "nil"
	}
	switch n.Kind {
	case "and", "or":
		return fmt.Sprintf("%s(%s, %s)", n.Kind, show(n.Left), show(n.Right))
	case "not":
		return fmt.Sprintf("not(%s)", show(n.Operand))
	case "in":
		return fmt.Sprintf("in(%s %v)", n.Field, n.Values)
	}
	return fmt.Sprintf("cmp(%s %s %#v)", n.Field, n.Op, n.Value)
}

func mustParse(t *testing.T, src string) *Node {
	t.Helper()
	n, err := Parse(src)
	if err != nil {
		t.Fatalf("Parse(%q): %v", src, err)
	}
	if n == nil {
		t.Fatalf("Parse(%q) returned nil", src)
	}
	return n
}

func expectTree(t *testing.T, src string, want *Node) {
	t.Helper()
	if got := mustParse(t, src); !same(got, want) {
		t.Errorf("Parse(%q):\n got  %s\n want %s", src, show(got), show(want))
	}
}

func TestComparisonAndInNodes(t *testing.T) {
	expectTree(t, `status = "open"`, cmp("status", "=", "open"))
	expectTree(t, `n >= -2.5`, cmp("n", ">=", -2.5))
	expectTree(t, `a.b != null`, cmp("a.b", "!=", nil))
	expectTree(t, `ok = true`, cmp("ok", "=", true))
	expectTree(t, `tag in ["a", "b"]`, in("tag", "a", "b"))
	expectTree(t, `tag in []`, in("tag"))
	expectTree(t, `x in [1, null, false]`, in("x", 1.0, nil, false))
	if n := mustParse(t, `tag in []`); n.Values == nil {
		t.Errorf("an empty list should give an empty, non-nil Values slice")
	}
}

func TestPrecedence(t *testing.T) {
	a, b, c := cmp("a", "=", 1.0), cmp("b", "=", 2.0), cmp("c", "=", 3.0)
	expectTree(t, "a = 1 or b = 2 and c = 3", or(a, and(b, c)))
	expectTree(t, "a = 1 and b = 2 or c = 3", or(and(a, b), c))
	expectTree(t, "a = 1 or b = 2 or c = 3", or(or(a, b), c))
	expectTree(t, "a = 1 and b = 2 and c = 3", and(and(a, b), c))
	expectTree(t, "not a = 1 and b = 2", and(not(a), b))
	expectTree(t, "not not a = 1", not(not(a)))
	expectTree(t, "not (a = 1 or b = 2)", not(or(a, b)))
	expectTree(t, "(a = 1 or b = 2) and c = 3", and(or(a, b), c))
	expectTree(t, "((a = 1))", a)
}

func TestDocumentedExample(t *testing.T) {
	expectTree(t, `status = "open" and (priority > 2 or tag in ["a","b"])`,
		and(cmp("status", "=", "open"), or(cmp("priority", ">", 2.0), in("tag", "a", "b"))))
}

func TestWhitespaceIsFree(t *testing.T) {
	expectTree(t, "\n a\t=\r\n1\n", cmp("a", "=", 1.0))
	expectTree(t, "a=1 and(b=2)", and(cmp("a", "=", 1.0), cmp("b", "=", 2.0)))
}

func TestParseErrors(t *testing.T) {
	cases := []errCase{
		{"", "end of input", 1, 1},
		{"   ", "end of input", 1, 4},
		{"status =", "end of input", 1, 9},
		{"(a = 1", "end of input", 1, 7},
		{"a = 1 b = 2", "expected", 1, 7},
		{"a = b", "expected", 1, 5},
		{"a in 1", "expected", 1, 6},
		{"a in [1,]", "expected", 1, 9},
		{"a in [1 2]", "expected", 1, 9},
		{`a in ["x"`, "end of input", 1, 10},
		{"a = 1)", "expected", 1, 6},
		{"and a = 1", "expected", 1, 1},
		{"()", "expected", 1, 2},
		{"a 1", "expected", 1, 3},
		{"a", "end of input", 1, 2},
		{"a = 1 and", "end of input", 1, 10},
		{"a = 1 and or b = 2", "expected", 1, 11},
		{"a = = 1", "expected", 1, 5},
		{"a == 1", "expected", 1, 4},
		{"not", "end of input", 1, 4},
		{"a = 1 and\n  b =", "end of input", 2, 6},
		{"a = 1\n\n  b = 2", "expected", 3, 3},
		{"a = #", "unexpected character '#'", 1, 5},
	}
	for _, c := range cases {
		n, err := Parse(c.src)
		if err == nil {
			t.Errorf("Parse(%q) should fail, got %s", c.src, show(n))
			continue
		}
		checkError(t, "Parse", err, c)
	}
}

func TestFoundTokenIsNamed(t *testing.T) {
	for src, re := range map[string]string{
		"a = 1 b = 2": `expected .*found identifier b at line 1 column 7`,
		"a = 1)":      `found '\)'`,
		"a = b":       `found identifier b`,
	} {
		_, err := Parse(src)
		if err == nil || !regexp.MustCompile(re).MatchString(err.Error()) {
			t.Errorf("Parse(%q): error %v should match %s", src, err, re)
		}
	}
}

func TestNestingLimit(t *testing.T) {
	nest := func(n int) string { return strings.Repeat("(", n) + "a = 1" + strings.Repeat(")", n) }
	expectTree(t, nest(100), cmp("a", "=", 1.0))
	_, err := Parse(nest(101))
	checkError(t, "Parse", err, errCase{"nest(101)", "nesting too deep", 1, 101})
	if n := mustParse(t, strings.Repeat("not ", 100)+"a = 1"); n.Kind != "not" {
		t.Errorf("100 nots should parse, got %s", show(n))
	}
	_, err = Parse(strings.Repeat("not ", 101) + "a = 1")
	checkError(t, "Parse", err, errCase{"101 nots", "nesting too deep", 1, 401})
	_, err = Parse(strings.Repeat("(", 50000))
	checkError(t, "Parse", err, errCase{"50000 parens", "nesting too deep", 1, 101})
}

func TestLongFlatChain(t *testing.T) {
	parts := make([]string, 300)
	for i := range parts {
		parts[i] = fmt.Sprintf("a = %d", i)
	}
	ast := mustParse(t, strings.Join(parts, " or "))
	if ast.Kind != "or" {
		t.Fatalf("got %s", show(ast))
	}
	if !Evaluate(ast, map[string]any{"a": 299}) || Evaluate(ast, map[string]any{"a": 300}) {
		t.Errorf("the chain should match 299 and not 300")
	}
}

func TestWhyARegexIsNotEnough(t *testing.T) {
	// A regex can match balanced parentheses only up to a depth fixed when it is written.
	balanced := func(depth int) *regexp.Regexp {
		inner := `[^()]*`
		for i := 0; i < depth; i++ {
			inner = `(?:[^()]|\(` + inner + `\))*`
		}
		return regexp.MustCompile("^" + inner + "$")
	}
	nest := func(n int) string { return strings.Repeat("(", n) + "x" + strings.Repeat(")", n) }
	re3 := balanced(3)
	if !re3.MatchString(nest(3)) {
		t.Errorf("depth 3 should match the depth 3 pattern")
	}
	if re3.MatchString(nest(4)) {
		t.Errorf("depth 4 is balanced but the depth 3 pattern cannot see it")
	}
	if !balanced(4).MatchString(nest(4)) {
		t.Errorf("depth 4 should match the depth 4 pattern")
	}
	// The recursive-descent parser has no such limit below MaxDepth.
	mustParse(t, strings.Replace(nest(4), "x", "a = 1", 1))
	mustParse(t, strings.Replace(nest(60), "x", "a = 1", 1))
}

// ---- evaluator ----

func record() map[string]any {
	return map[string]any{
		"status":   "open",
		"priority": 3,
		"tag":      "a",
		"done":     false,
		"note":     nil,
		"score":    1.5,
		"user": map[string]any{
			"name":    "ann",
			"age":     int64(30),
			"address": map[string]any{"city": "Oslo"},
		},
		"list": []any{1, 2},
	}
}

func check(t *testing.T, rec map[string]any, table map[string]bool) {
	t.Helper()
	for src, want := range table {
		if got := Evaluate(mustParse(t, src), rec); got != want {
			t.Errorf("%s: got %v, want %v", src, got, want)
		}
	}
}

func TestDocumentedExampleAgainstRecords(t *testing.T) {
	src := `status = "open" and (priority > 2 or tag in ["a","b"])`
	ast := mustParse(t, src)
	cases := []struct {
		rec  map[string]any
		want bool
	}{
		{record(), true},
		{map[string]any{"status": "open", "priority": 1, "tag": "b"}, true},
		{map[string]any{"status": "open", "priority": 1, "tag": "c"}, false},
		{map[string]any{"status": "closed", "priority": 9, "tag": "a"}, false},
		{map[string]any{}, false},
		{nil, false},
	}
	for i, c := range cases {
		if got := Evaluate(ast, c.rec); got != c.want {
			t.Errorf("case %d: got %v, want %v", i, got, c.want)
		}
	}
}

func TestEquality(t *testing.T) {
	check(t, record(), map[string]bool{
		`status = "open"`:    true,
		`status = "Open"`:    false,
		`status != "open"`:   false,
		`status != "closed"`: true,
		`priority = 3`:       true,
		`priority = 3.0`:     true,
		`score = 1.5`:        true,
		`done = false`:       true,
		`done = 0`:           false,
		`priority = "3"`:     false,
		`priority = true`:    false,
		`user.age = 30`:      true,
	})
}

func TestOrdering(t *testing.T) {
	check(t, record(), map[string]bool{
		`priority > 2`:     true,
		`priority > 3`:     false,
		`priority >= 3`:    true,
		`priority < 4`:     true,
		`priority <= 2`:    false,
		`score < 2`:        true,
		`status < "pen"`:   true,
		`status > "pen"`:   false,
		`status >= "open"`: true,
		`priority > "2"`:   false,
		`priority < "2"`:   false,
		`status > 1`:       false,
		`done > 0`:         false,
		`done < true`:      false,
		`user.age > 29`:    true,
	})
}

func TestStringsOrderByCodePoint(t *testing.T) {
	check(t, map[string]any{"s": "a"}, map[string]bool{`s < "b"`: true, `s < "ab"`: true})
	check(t, map[string]any{"s": "\U0001F600"}, map[string]bool{`s < "\uffff"`: false, `s > "\uffff"`: true})
}

func TestMissingFieldsBehaveLikeNull(t *testing.T) {
	check(t, record(), map[string]bool{
		`nothing = "x"`:     false,
		`nothing != "x"`:    true,
		`nothing = null`:    true,
		`note = null`:       true,
		`note != null`:      false,
		`status = null`:     false,
		`nothing > 1`:       false,
		`nothing < 1`:       false,
		`nothing in [1, 2]`: false,
		`nothing in [null]`: true,
		`not nothing > 1`:   true,
	})
}

func TestIn(t *testing.T) {
	check(t, record(), map[string]bool{
		`tag in ["a", "b"]`:     true,
		`tag in ["b", "c"]`:     false,
		`tag in []`:             false,
		`priority in [1, 2, 3]`: true,
		`priority in ["3"]`:     false,
		`done in [false]`:       true,
		`done in [0]`:           false,
	})
}

func TestDottedNames(t *testing.T) {
	check(t, record(), map[string]bool{
		`user.name = "ann"`:          true,
		`user.age >= 18`:             true,
		`user.address.city = "Oslo"`: true,
		`user.address.zip = null`:    true,
		`user.name.first = null`:     true,
		`status.length = 4`:          false,
		`nothing.at.all = null`:      true,
		`list.length = 2`:            false,
	})
}

func TestNotAndOr(t *testing.T) {
	check(t, record(), map[string]bool{
		`not status = "closed"`:                               true,
		`not (status = "open" and priority = 3)`:              false,
		`not not done = false`:                                true,
		`status = "closed" or priority = 3`:                   true,
		`status = "closed" or priority = 4`:                   false,
		`status = "open" and priority = 4`:                    false,
		`priority = 3 or status = "closed" and done = true`:   true,
		`(priority = 3 or status = "closed") and done = true`: false,
	})
}

func TestEvaluateLeavesTreeAlone(t *testing.T) {
	ast := mustParse(t, "a = 1 and b in [2, 3]")
	before := show(ast)
	for _, c := range []struct {
		b    int
		want bool
	}{{2, true}, {4, false}, {3, true}} {
		if got := Evaluate(ast, map[string]any{"a": 1, "b": c.b}); got != c.want {
			t.Errorf("b=%d: got %v, want %v", c.b, got, c.want)
		}
	}
	if after := show(ast); after != before {
		t.Errorf("tree changed: %s -> %s", before, after)
	}
}
