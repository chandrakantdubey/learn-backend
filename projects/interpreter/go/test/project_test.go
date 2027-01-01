package interpreter

import (
	"errors"
	"reflect"
	"regexp"
	"strings"
	"testing"
)

// out runs a program and returns the printed lines.
func out(t *testing.T, src string, opts ...Options) []string {
	t.Helper()
	var o Options
	if len(opts) > 0 {
		o = opts[0]
	}
	res, err := Run(src, o)
	if err != nil {
		t.Fatalf("run %q: %v", src, err)
	}
	return res.Output
}

func eq(t *testing.T, got []string, want ...string) {
	t.Helper()
	if want == nil {
		want = []string{}
	}
	if got == nil {
		got = []string{}
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %q, want %q", got, want)
	}
}

// fails runs src and expects a *LangError of the given kind. line < 0 skips the
// line check; an empty pattern skips the message check.
func fails(t *testing.T, src, kind string, line int, pattern string, opts ...Options) *LangError {
	t.Helper()
	var o Options
	if len(opts) > 0 {
		o = opts[0]
	}
	_, err := Run(src, o)
	var le *LangError
	if !errors.As(err, &le) {
		t.Fatalf("run %q: expected *LangError, got %v", src, err)
	}
	if le.Kind != kind {
		t.Fatalf("run %q: kind %q, want %q (%v)", src, le.Kind, kind, le)
	}
	if line >= 0 && le.Line != line {
		t.Fatalf("run %q: line %d, want %d (%v)", src, le.Line, line, le)
	}
	if pattern != "" && !regexp.MustCompile(pattern).MatchString(le.Error()) {
		t.Fatalf("run %q: message %q does not match %q", src, le.Error(), pattern)
	}
	return le
}

func types(tokens []Token) []TokenType {
	var r []TokenType
	for _, tk := range tokens {
		r = append(r, tk.Type)
	}
	return r
}

func lines(tokens []Token) []int {
	var r []int
	for _, tk := range tokens {
		r = append(r, tk.Line)
	}
	return r
}

func tokenize(t *testing.T, src string) []Token {
	t.Helper()
	tokens, err := Tokenize(src)
	if err != nil {
		t.Fatalf("tokenize %q: %v", src, err)
	}
	return tokens
}

// ---------------------------------------------------------------- tokenizer

func TestTokenizeASmallProgram(t *testing.T) {
	defer guard(t)
	tokens := tokenize(t, "var x = 12.5; // note\nprint x >= \"a\\n\";")
	want := []TokenType{Var, Identifier, Equal, Number, Semicolon, Print, Identifier, GreaterEqual, String, Semicolon, EOF}
	if !reflect.DeepEqual(types(tokens), want) {
		t.Fatalf("types: %v", types(tokens))
	}
	if tokens[3].Literal != 12.5 {
		t.Fatalf("number literal: %v", tokens[3].Literal)
	}
	if tokens[8].Literal != "a\n" {
		t.Fatalf("string literal: %q", tokens[8].Literal)
	}
	if !reflect.DeepEqual(lines(tokens), []int{1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2}) {
		t.Fatalf("lines: %v", lines(tokens))
	}
	if tokens[1].Lexeme != "x" {
		t.Fatalf("lexeme: %q", tokens[1].Lexeme)
	}
}

func TestTokenizeOperatorsAndKeywords(t *testing.T) {
	defer guard(t)
	got := types(tokenize(t, "! != = == < <= > >= + - * / % ( ) { } [ ] , ; and or if else while for return true false nil fun"))
	want := []TokenType{Bang, BangEqual, Equal, EqualEqual, Less, LessEqual, Greater, GreaterEqual, Plus, Minus, Star, Slash, Percent,
		LeftParen, RightParen, LeftBrace, RightBrace, LeftBracket, RightBracket, Comma, Semicolon,
		And, Or, If, Else, While, For, Return, True, False, Nil, Fun, EOF}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %v", got)
	}
	// The token type values are the specification's names.
	if string(LeftParen) != "LEFT_PAREN" || string(GreaterEqual) != "GREATER_EQUAL" || string(EOF) != "EOF" {
		t.Fatal("token type names")
	}
}

func TestTokenizeIdentifiersNumbersMultilineStrings(t *testing.T) {
	defer guard(t)
	tokens := tokenize(t, "variable format 007 3.14 \"two\nlines\" nilly")
	want := []TokenType{Identifier, Identifier, Number, Number, String, Identifier, EOF}
	if !reflect.DeepEqual(types(tokens), want) {
		t.Fatalf("got %v", types(tokens))
	}
	if tokens[2].Literal != 7.0 {
		t.Fatalf("007: %v", tokens[2].Literal)
	}
	if tokens[4].Literal != "two\nlines" {
		t.Fatalf("string: %q", tokens[4].Literal)
	}
	if tokens[5].Line != 2 {
		t.Fatalf("line: %d", tokens[5].Line)
	}
}

func TestTokenizeLexicalErrors(t *testing.T) {
	defer guard(t)
	for _, c := range []struct {
		src  string
		line int
	}{{"var a = @;", 1}, {"\n\nprint \"never closed;", 3}} {
		_, err := Tokenize(c.src)
		var le *LangError
		if !errors.As(err, &le) || le.Kind != KindSyntax || le.Line != c.line {
			t.Fatalf("tokenize %q: %v", c.src, err)
		}
	}
	for _, src := range []string{"", "// only a comment"} {
		if got := types(tokenize(t, src)); !reflect.DeepEqual(got, []TokenType{EOF}) {
			t.Fatalf("tokenize %q: %v", src, got)
		}
	}
}

// ---------------------------------------------------------------- expressions

func TestArithmeticAndPrecedence(t *testing.T) {
	defer guard(t)
	eq(t, out(t, "print 1 + 2 * 3; print (1 + 2) * 3; print 10 / 4; print 7 % 3; print -2 * -3; print 2 - 3 - 4; print 100 / 10 / 5;"),
		"7", "9", "2.5", "1", "6", "-5", "2")
	eq(t, out(t, "print 0.1 + 0.2 == 0.3;"), "false")
}

func TestStringsAndEscapes(t *testing.T) {
	defer guard(t)
	eq(t, out(t, "print \"a\" + \"b\"; print \"tab\\there\"; print \"q\\\"uote\"; print \"line1\nline2\";"),
		"ab", "tab\there", "q\"uote", "line1\nline2")
}

func TestComparisonAndEquality(t *testing.T) {
	defer guard(t)
	eq(t, out(t, `print 1 < 2; print 2 <= 2; print "a" < "b"; print 3 > 4; print nil == nil; print 1 == "1"; print "x" == "x"; print true != false; print nil == false;`),
		"true", "true", "true", "false", "true", "false", "true", "true", "false")
	eq(t, out(t, "var a = [1]; var b = [1]; print a == a; print a == b;"), "true", "false")
}

func TestTruthinessOnlyNilAndFalseAreFalsy(t *testing.T) {
	defer guard(t)
	eq(t, out(t, `print !nil; print !false; print !0; print !""; print ![]; print !!"x";`),
		"true", "true", "false", "false", "false", "true")
}

func TestAndOrShortCircuitAndReturnTheDecidingOperand(t *testing.T) {
	defer guard(t)
	eq(t, out(t, `print nil or "default"; print 1 or 2; print 1 and 2; print nil and 2; print false or false;`),
		"default", "1", "2", "nil", "false")
	eq(t, out(t, `fun boom() { print "evaluated"; return true; } print false and boom(); print true or boom();`), "false", "true")
}

func TestAssignmentIsAnExpressionAndRightAssociative(t *testing.T) {
	defer guard(t)
	eq(t, out(t, "var a; var b; a = b = 3; print a; print b; print (a = 5) + 1;"), "3", "3", "6")
}

// ---------------------------------------------------------------- statements

func TestVariablesDefaultsAndReassignment(t *testing.T) {
	defer guard(t)
	eq(t, out(t, "var a = 1; a = a + 1; print a; var b; print b; var a = 10; print a;"), "2", "nil", "10")
}

func TestIfElseIncludingDanglingElse(t *testing.T) {
	defer guard(t)
	eq(t, out(t, `if (1 < 2) print "yes"; else print "no"; if (nil) print "x"; else print "else";`), "yes", "else")
	eq(t, out(t, `if (true) if (false) print "a"; else print "b";`), "b")
}

func TestWhileAndForLoopsWithScopedLoopVariables(t *testing.T) {
	defer guard(t)
	eq(t, out(t, "var i = 0; var s = 0; while (i < 5) { i = i + 1; s = s + i; } print s;"), "15")
	eq(t, out(t, "var s = 0; for (var i = 1; i <= 10; i = i + 1) s = s + i; print s;"), "55")
	eq(t, out(t, `var i = "outer"; for (var i = 0; i < 2; i = i + 1) print i; print i;`), "0", "1", "outer")
	eq(t, out(t, "var n = 0; for (; n < 99;) { n = n + 1; if (n == 3) { print n; n = 99; } }"), "3")
}

func TestBlockScopingAndShadowing(t *testing.T) {
	defer guard(t)
	eq(t, out(t, `var a = "global"; { var a = "inner"; print a; } print a; { a = "changed"; } print a;`),
		"inner", "global", "changed")
}

// ---------------------------------------------------------------- functions

func TestFunctionsParametersRecursion(t *testing.T) {
	defer guard(t)
	eq(t, out(t, "fun add(a, b) { return a + b; } print add(2, 3); fun fib(n) { if (n < 2) return n; return fib(n - 1) + fib(n - 2); } print fib(15);"),
		"5", "610")
}

func TestFunctionsWithoutReturnBareReturnEarlyReturnFromLoops(t *testing.T) {
	defer guard(t)
	eq(t, out(t, "fun a() {} print a(); fun b() { return; } print b(); fun c() { for (var i = 0; i < 10; i = i + 1) { if (i == 3) return i; } } print c();"),
		"nil", "nil", "3")
}

func TestFirstClassAndHigherOrderFunctions(t *testing.T) {
	defer guard(t)
	eq(t, out(t, "fun sq(n) { return n * n; } fun apply(f, x) { return f(x); } print apply(sq, 7); var g = sq; print g(3); print sq;"),
		"49", "9", "<fn sq>")
	eq(t, out(t, "fun compose(f, g) { fun h(x) { return f(g(x)); } return h; } fun inc(x) { return x + 1; } fun dbl(x) { return x * 2; } print compose(inc, dbl)(5);"),
		"11")
}

func TestClosuresKeepTheirOwnState(t *testing.T) {
	defer guard(t)
	src := `
    fun makeCounter() { var n = 0; fun next() { n = n + 1; return n; } return next; }
    var a = makeCounter(); var b = makeCounter();
    a(); a();
    print a(); print b();`
	eq(t, out(t, src), "3", "1")
}

func TestClosuresCaptureVariablesNotValues(t *testing.T) {
	defer guard(t)
	eq(t, out(t, "var f; { var x = 1; fun g() { return x; } f = g; x = 2; } print f();"), "2")
	loop := `
    var fns = [];
    for (var i = 0; i < 3; i = i + 1) { var j = i; fun f() { return j; } push(fns, f); }
    print fns[0](); print fns[2]();`
	eq(t, out(t, loop), "0", "2")
}

func TestGlobalsDefinedAfterAndNestedDefinitions(t *testing.T) {
	defer guard(t)
	eq(t, out(t, `fun f() { return later; } var later = "ok"; print f();`), "ok")
	eq(t, out(t, `fun outer() { fun inner() { return "deep"; } return inner(); } print outer();`), "deep")
}

// ---------------------------------------------------------------- lists, strings, builtins

func TestListsLiteralsIndexingAssignmentPushPopLen(t *testing.T) {
	defer guard(t)
	eq(t, out(t, "var xs = [1, 2, 3]; push(xs, 4); print len(xs); print xs[0] + xs[3]; xs[1] = 20; print xs; print pop(xs); print xs; print [];"),
		"4", "5", "[1, 20, 3, 4]", "4", "[1, 20, 3]", "[]")
	eq(t, out(t, `print ["a", 1, nil, true, [2]];`), `["a", 1, nil, true, [2]]`)
	eq(t, out(t, "var m = [[1, 2], [3, 4]]; m[1][0] = 9; print m;"), "[[1, 2], [9, 4]]")
}

func TestListsAreReferences(t *testing.T) {
	defer guard(t)
	eq(t, out(t, "var a = [1]; var b = a; push(b, 2); print a; fun grow(l) { push(l, 3); } grow(a); print len(b);"), "[1, 2]", "3")
}

func TestStringsLenIndexingStrNumType(t *testing.T) {
	defer guard(t)
	eq(t, out(t, `print len("hello"); print "hello"[1]; print str(12.5) + "!"; print str(nil); print str([1, "a"]); print num("42") + 1; print num("x"); print num(" 7 "); print num("");`),
		"5", "e", "12.5!", "nil", `[1, "a"]`, "43", "nil", "7", "nil")
	eq(t, out(t, `print type(1); print type("s"); print type(true); print type(nil); print type([]); fun f() {} print type(f); print type(len);`),
		"number", "string", "bool", "nil", "list", "function", "function")
}

func TestNumberFormatting(t *testing.T) {
	defer guard(t)
	eq(t, out(t, "print 3; print 3.0; print 2.50; print 1 / 3; print -0; print 10 / 2; print 1000000 * 1000000;"),
		"3", "3", "2.5", "0.3333333333333333", "0", "5", "1000000000000")
}

func TestNumberFormattingEdgeCases(t *testing.T) {
	defer guard(t)
	// Not in the Node.js suite: the specification says "as JavaScript prints them".
	eq(t, out(t, "print 123456789 * 1000000000000; print 1 / 1000000; print 1 / 10000000; print 1000000 * 1000000 * 1000000 * 1000000; print 0.1 + 0.2; print 0 - 1;"),
		"123456789000000000000", "0.000001", "1e-7", "1e+24", "0.30000000000000004", "-1")
	eq(t, out(t, `print num("1e3"); print num("-.5"); print num("abc1"); print num("1e999");`), "1000", "-0.5", "nil", "nil")
}

func TestUnicodeStringsCountCodePoints(t *testing.T) {
	defer guard(t)
	// Not in the Node.js suite: Go strings are UTF-8 bytes, Tiny strings are code points.
	eq(t, out(t, `print len("héllo"); print "héllo"[1]; print ["é\n"];`), "5", "é", `["é\n"]`)
}

// ---------------------------------------------------------------- real programs

func TestFizzbuzz(t *testing.T) {
	defer guard(t)
	src := `
    for (var i = 1; i <= 15; i = i + 1) {
      if (i % 15 == 0) print "FizzBuzz";
      else if (i % 3 == 0) print "Fizz";
      else if (i % 5 == 0) print "Buzz";
      else print i;
    }`
	eq(t, out(t, src), "1", "2", "Fizz", "4", "Buzz", "Fizz", "7", "8", "Fizz", "Buzz", "11", "Fizz", "13", "14", "FizzBuzz")
}

func TestBubbleSortOnAList(t *testing.T) {
	defer guard(t)
	src := `
    fun sort(xs) {
      var n = len(xs);
      for (var i = 0; i < n; i = i + 1) {
        for (var j = 0; j < n - i - 1; j = j + 1) {
          if (xs[j] > xs[j + 1]) { var t = xs[j]; xs[j] = xs[j + 1]; xs[j + 1] = t; }
        }
      }
      return xs;
    }
    print sort([5, 2, 9, 1, 5, 6, -3]);`
	eq(t, out(t, src), "[-3, 1, 2, 5, 5, 6, 9]")
}

func TestSieveOfEratosthenesAndGcd(t *testing.T) {
	defer guard(t)
	src := `
    fun primes(limit) {
      var flags = [];
      for (var i = 0; i <= limit; i = i + 1) push(flags, true);
      var found = [];
      for (var p = 2; p <= limit; p = p + 1) {
        if (flags[p]) { push(found, p); for (var m = p * p; m <= limit; m = m + p) flags[m] = false; }
      }
      return found;
    }
    print primes(30);
    fun gcd(a, b) { if (b == 0) return a; return gcd(b, a % b); }
    print gcd(48, 18);`
	eq(t, out(t, src), "[2, 3, 5, 7, 11, 13, 17, 19, 23, 29]", "6")
}

func TestStringBuildingAndJoin(t *testing.T) {
	defer guard(t)
	src := `
    fun join(xs, sep) { var s = ""; for (var i = 0; i < len(xs); i = i + 1) { if (i > 0) s = s + sep; s = s + str(xs[i]); } return s; }
    print join([1, 2, 3], ", ");`
	eq(t, out(t, src), "1, 2, 3")
}

func TestCommentsAndWhitespaceAreIgnored(t *testing.T) {
	defer guard(t)
	eq(t, out(t, "// leading\nprint 1; // trailing\n\n\t print 2;   \r\n// end"), "1", "2")
}

// ---------------------------------------------------------------- errors

func TestRuntimeErrorsCarryKindLineAndOutput(t *testing.T) {
	defer guard(t)
	le := fails(t, "print 1;\nprint 2;\nprint 1 + \"a\";\nprint 3;", KindRuntime, 3, `Operands must`)
	eq(t, le.Output, "1", "2")
}

func TestRuntimeErrorCatalogue(t *testing.T) {
	defer guard(t)
	for _, c := range []struct {
		src     string
		line    int
		pattern string
	}{
		{"print x;", 1, `Undefined variable`},
		{"\n\nx = 1;", 3, `Undefined variable`},
		{"print 1 / 0;", 1, `Division by zero`},
		{"print 5 % 0;", 1, `Division by zero`},
		{`var a = "s"; a();`, 1, `Can only call functions`},
		{"fun f(a, b) {} f(1);", 1, `Expected 2 arguments but got 1`},
		{"print len();", 1, `Expected 1 arguments but got 0`},
		{"print [1, 2][5];", 1, `out of range`},
		{"print [1][-1];", 1, `out of range`},
		{"print [1][0.5];", 1, `integer`},
		{"var x = 5; x[0] = 1;", 1, `list`},
		{`print "a" - 1;`, 1, `Operands must`},
		{`print -"a";`, 1, `Operand must`},
		{`print 1 < "a";`, 1, `Operands must`},
		{"print nil + nil;", 1, `Operands must`},
		{"pop([]);", 1, `empty`},
		{"push(1, 2);", 1, `list`},
		{"print len(5);", 1, `string or list`},
		{"fun f() { return g(); }\nfun g() { return 1 / 0; }\nf();", 2, `Division by zero`},
	} {
		fails(t, c.src, KindRuntime, c.line, c.pattern)
	}
}

func TestSyntaxErrorsAreReportedBeforeAnythingRuns(t *testing.T) {
	defer guard(t)
	for _, c := range []struct {
		src  string
		line int
	}{
		{`print "before"; print 1 +;`, 1},
		{"print \"before\";\nvar = 5;", 2},
		{"print 1", 1},
		{"print (1 + 2;", 1},
		{"{ print 1;", 1},
		{"print 1;\n1 = 2;", 2},
		{"fun f( { }", 1},
		{"if 1 print 2;", 1},
		{"return 5;", 1},
		{"print @;", 1},
		{`print "oops;`, 1},
		{"[1, 2;", 1},
	} {
		le := fails(t, c.src, KindSyntax, c.line, "")
		if len(le.Output) != 0 {
			t.Fatalf("%q: nothing may run when the program does not parse, got %q", c.src, le.Output)
		}
	}
}

// ---------------------------------------------------------------- sandboxing

func TestInfiniteLoopsHitTheStepLimit(t *testing.T) {
	defer guard(t)
	fails(t, "while (true) {}", KindLimit, -1, "", Options{MaxSteps: 10_000})
	fails(t, "for (;;) { var x = 1; }", KindLimit, -1, "", Options{MaxSteps: 10_000})
	le := fails(t, "var i = 0; while (true) { i = i + 1; print i; }", KindLimit, -1, "", Options{MaxSteps: 500})
	if len(le.Output) == 0 || len(le.Output) >= 500 {
		t.Fatalf("output lines: %d", len(le.Output))
	}
}

func TestRunawayRecursionHitsTheCallDepthLimit(t *testing.T) {
	defer guard(t)
	fails(t, "fun f() { return f(); } f();", KindLimit, 1, "")
	fails(t, "fun f(n) { return f(n + 1); } f(0);", KindLimit, -1, "", Options{MaxDepth: 50})
}

func TestDeepRecursionWithinTheLimitWorks(t *testing.T) {
	defer guard(t)
	eq(t, out(t, "fun sum(n) { if (n == 0) return 0; return n + sum(n - 1); } print sum(100);"), "5050")
	eq(t, out(t, "fun sum(n) { if (n == 0) return 0; return n + sum(n - 1); } print sum(500);", Options{MaxDepth: 1000}), "125250")
}

func TestALoopOfAFewThousandIterationsFitsTheDefaultBudget(t *testing.T) {
	defer guard(t)
	eq(t, out(t, "var s = 0; for (var i = 0; i < 5000; i = i + 1) s = s + i; print s;"), "12497500")
}

func TestScriptsCannotReachHostInternals(t *testing.T) {
	defer guard(t)
	for _, src := range []string{
		"print constructor;",
		"print __proto__;",
		"print init;",
		"print main;",
		"var toString = 1; print toString; print hasOwnProperty;",
	} {
		fails(t, src, KindRuntime, 1, `Undefined variable`)
	}
}

func TestErrorMessageFormat(t *testing.T) {
	defer guard(t)
	le := fails(t, "\nprint x;", KindRuntime, 2, "")
	if !strings.HasPrefix(le.Error(), "[line 2] ") {
		t.Fatalf("Error(): %q", le.Error())
	}
}
