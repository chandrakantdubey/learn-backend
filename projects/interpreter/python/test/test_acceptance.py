import os
import sys
import unittest

TARGET = "reference" if os.environ.get("PROJECT_TARGET") == "reference" else "starter"
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", TARGET))

import interpreter as m  # noqa: E402


def out(src, **options):
    return m.run(src, **options).output


class Base(unittest.TestCase):
    def fails(self, src, kind, line=None, pattern=None, **options):
        with self.assertRaises(m.LangError) as ctx:
            m.run(src, **options)
        e = ctx.exception
        self.assertEqual(e.kind, kind, str(e))
        if line is not None:
            self.assertEqual(e.line, line, str(e))
        if pattern:
            self.assertRegex(e.message, pattern)
        return e


class TokenizerTest(Base):
    def test_a_small_program(self):
        tokens = m.tokenize('var x = 12.5; // note\nprint x >= "a\\n";')
        self.assertEqual(
            [t.type for t in tokens],
            ["VAR", "IDENTIFIER", "EQUAL", "NUMBER", "SEMICOLON", "PRINT", "IDENTIFIER",
             "GREATER_EQUAL", "STRING", "SEMICOLON", "EOF"],
        )
        self.assertEqual(tokens[3].literal, 12.5)
        self.assertEqual(tokens[8].literal, "a\n")
        self.assertEqual([t.line for t in tokens], [1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2])
        self.assertEqual(tokens[1].lexeme, "x")

    def test_operators_and_keywords(self):
        types = [t.type for t in m.tokenize(
            "! != = == < <= > >= + - * / % ( ) { } [ ] , ; and or if else while for return true false nil fun")]
        self.assertEqual(types, [
            "BANG", "BANG_EQUAL", "EQUAL", "EQUAL_EQUAL", "LESS", "LESS_EQUAL", "GREATER", "GREATER_EQUAL",
            "PLUS", "MINUS", "STAR", "SLASH", "PERCENT", "LEFT_PAREN", "RIGHT_PAREN", "LEFT_BRACE",
            "RIGHT_BRACE", "LEFT_BRACKET", "RIGHT_BRACKET", "COMMA", "SEMICOLON", "AND", "OR", "IF", "ELSE",
            "WHILE", "FOR", "RETURN", "TRUE", "FALSE", "NIL", "FUN", "EOF"])

    def test_identifiers_that_start_with_keywords_numbers_multiline_strings(self):
        tokens = m.tokenize('variable format 007 3.14 "two\nlines" nilly')
        self.assertEqual([t.type for t in tokens],
                         ["IDENTIFIER", "IDENTIFIER", "NUMBER", "NUMBER", "STRING", "IDENTIFIER", "EOF"])
        self.assertEqual(tokens[2].literal, 7)
        self.assertEqual(tokens[4].literal, "two\nlines")
        self.assertEqual(tokens[5].line, 2)

    def test_lexical_errors(self):
        with self.assertRaises(m.LangError) as ctx:
            m.tokenize("var a = @;")
        self.assertEqual((ctx.exception.kind, ctx.exception.line), ("syntax", 1))
        with self.assertRaises(m.LangError) as ctx:
            m.tokenize('\n\nprint "never closed;')
        self.assertEqual((ctx.exception.kind, ctx.exception.line), ("syntax", 3))
        self.assertEqual([t.type for t in m.tokenize("")], ["EOF"])
        self.assertEqual([t.type for t in m.tokenize("// only a comment")], ["EOF"])


class ExpressionTest(Base):
    def test_arithmetic_and_precedence(self):
        self.assertEqual(
            out("print 1 + 2 * 3; print (1 + 2) * 3; print 10 / 4; print 7 % 3; print -2 * -3; print 2 - 3 - 4; print 100 / 10 / 5;"),
            ["7", "9", "2.5", "1", "6", "-5", "2"])
        self.assertEqual(out("print 0.1 + 0.2 == 0.3;"), ["false"])

    def test_strings_and_escapes(self):
        self.assertEqual(
            out('print "a" + "b"; print "tab\\there"; print "q\\"uote"; print "line1\nline2";'),
            ["ab", "tab\there", 'q"uote', "line1\nline2"])

    def test_comparison_and_equality(self):
        self.assertEqual(
            out('print 1 < 2; print 2 <= 2; print "a" < "b"; print 3 > 4; print nil == nil; print 1 == "1"; print "x" == "x"; print true != false; print nil == false;'),
            ["true", "true", "true", "false", "true", "false", "true", "true", "false"])
        self.assertEqual(out("var a = [1]; var b = [1]; print a == a; print a == b;"), ["true", "false"])

    def test_truthiness_only_nil_and_false_are_falsy(self):
        self.assertEqual(out('print !nil; print !false; print !0; print !""; print ![]; print !!"x";'),
                         ["true", "true", "false", "false", "false", "true"])

    def test_and_or_short_circuit_and_return_the_deciding_operand(self):
        self.assertEqual(out('print nil or "default"; print 1 or 2; print 1 and 2; print nil and 2; print false or false;'),
                         ["default", "1", "2", "nil", "false"])
        self.assertEqual(out('fun boom() { print "evaluated"; return true; } print false and boom(); print true or boom();'),
                         ["false", "true"])

    def test_assignment_is_an_expression_and_right_associative(self):
        self.assertEqual(out("var a; var b; a = b = 3; print a; print b; print (a = 5) + 1;"), ["3", "3", "6"])


class StatementTest(Base):
    def test_variables_defaults_and_reassignment(self):
        self.assertEqual(out("var a = 1; a = a + 1; print a; var b; print b; var a = 10; print a;"), ["2", "nil", "10"])

    def test_if_else_including_dangling_else(self):
        self.assertEqual(out('if (1 < 2) print "yes"; else print "no"; if (nil) print "x"; else print "else";'), ["yes", "else"])
        self.assertEqual(out('if (true) if (false) print "a"; else print "b";'), ["b"])

    def test_while_and_for_loops_with_scoped_loop_variables(self):
        self.assertEqual(out("var i = 0; var s = 0; while (i < 5) { i = i + 1; s = s + i; } print s;"), ["15"])
        self.assertEqual(out("var s = 0; for (var i = 1; i <= 10; i = i + 1) s = s + i; print s;"), ["55"])
        self.assertEqual(out('var i = "outer"; for (var i = 0; i < 2; i = i + 1) print i; print i;'), ["0", "1", "outer"])
        self.assertEqual(out("var n = 0; for (; n < 99;) { n = n + 1; if (n == 3) { print n; n = 99; } }"), ["3"])

    def test_block_scoping_and_shadowing(self):
        self.assertEqual(
            out('var a = "global"; { var a = "inner"; print a; } print a; { a = "changed"; } print a;'),
            ["inner", "global", "changed"])


class FunctionTest(Base):
    def test_functions_parameters_recursion(self):
        self.assertEqual(
            out("fun add(a, b) { return a + b; } print add(2, 3); fun fib(n) { if (n < 2) return n; return fib(n - 1) + fib(n - 2); } print fib(15);"),
            ["5", "610"])

    def test_no_return_bare_return_early_return_from_loops(self):
        self.assertEqual(
            out("fun a() {} print a(); fun b() { return; } print b(); fun c() { for (var i = 0; i < 10; i = i + 1) { if (i == 3) return i; } } print c();"),
            ["nil", "nil", "3"])

    def test_first_class_and_higher_order_functions(self):
        self.assertEqual(
            out("fun sq(n) { return n * n; } fun apply(f, x) { return f(x); } print apply(sq, 7); var g = sq; print g(3); print sq;"),
            ["49", "9", "<fn sq>"])
        self.assertEqual(
            out("fun compose(f, g) { fun h(x) { return f(g(x)); } return h; } fun inc(x) { return x + 1; } fun dbl(x) { return x * 2; } print compose(inc, dbl)(5);"),
            ["11"])

    def test_closures_keep_their_own_state(self):
        src = """
            fun makeCounter() { var n = 0; fun next() { n = n + 1; return n; } return next; }
            var a = makeCounter(); var b = makeCounter();
            a(); a();
            print a(); print b();"""
        self.assertEqual(out(src), ["3", "1"])

    def test_closures_capture_variables_not_values(self):
        self.assertEqual(out("var f; { var x = 1; fun g() { return x; } f = g; x = 2; } print f();"), ["2"])
        loop = """
            var fns = [];
            for (var i = 0; i < 3; i = i + 1) { var j = i; fun f() { return j; } push(fns, f); }
            print fns[0](); print fns[2]();"""
        self.assertEqual(out(loop), ["0", "2"])

    def test_globals_defined_after_and_nested_definitions(self):
        self.assertEqual(out('fun f() { return later; } var later = "ok"; print f();'), ["ok"])
        self.assertEqual(out('fun outer() { fun inner() { return "deep"; } return inner(); } print outer();'), ["deep"])


class BuiltinTest(Base):
    def test_lists_literals_indexing_assignment_push_pop_len(self):
        self.assertEqual(
            out("var xs = [1, 2, 3]; push(xs, 4); print len(xs); print xs[0] + xs[3]; xs[1] = 20; print xs; print pop(xs); print xs; print [];"),
            ["4", "5", "[1, 20, 3, 4]", "4", "[1, 20, 3]", "[]"])
        self.assertEqual(out('print ["a", 1, nil, true, [2]];'), ['["a", 1, nil, true, [2]]'])
        self.assertEqual(out("var m = [[1, 2], [3, 4]]; m[1][0] = 9; print m;"), ["[[1, 2], [9, 4]]"])

    def test_lists_are_references(self):
        self.assertEqual(out("var a = [1]; var b = a; push(b, 2); print a; fun grow(l) { push(l, 3); } grow(a); print len(b);"),
                         ["[1, 2]", "3"])

    def test_strings_len_indexing_str_num_type(self):
        self.assertEqual(
            out('print len("hello"); print "hello"[1]; print str(12.5) + "!"; print str(nil); print str([1, "a"]); print num("42") + 1; print num("x"); print num(" 7 "); print num("");'),
            ["5", "e", "12.5!", "nil", '[1, "a"]', "43", "nil", "7", "nil"])
        self.assertEqual(
            out("print type(1); print type(\"s\"); print type(true); print type(nil); print type([]); fun f() {} print type(f); print type(len);"),
            ["number", "string", "bool", "nil", "list", "function", "function"])

    def test_number_formatting(self):
        self.assertEqual(
            out("print 3; print 3.0; print 2.50; print 1 / 3; print -0; print 10 / 2; print 1000000 * 1000000;"),
            ["3", "3", "2.5", "0.3333333333333333", "0", "5", "1000000000000"])

    def test_number_formatting_edge_cases(self):
        # Not in the Node.js suite: the spec says "as JavaScript prints them".
        self.assertEqual(
            out("print 123456789 * 1000000000000; print 1 / 1000000; print 1 / 10000000; print 1000000 * 1000000 * 1000000 * 1000000; print 0.1 + 0.2; print 0 - 1;"),
            ["123456789000000000000", "0.000001", "1e-7", "1e+24", "0.30000000000000004", "-1"])
        self.assertEqual(out('print num("1e3"); print num("-.5"); print num("abc1"); print num("1e999");'),
                         ["1000", "-0.5", "nil", "nil"])


class ProgramTest(Base):
    def test_fizzbuzz(self):
        src = """
            for (var i = 1; i <= 15; i = i + 1) {
              if (i % 15 == 0) print "FizzBuzz";
              else if (i % 3 == 0) print "Fizz";
              else if (i % 5 == 0) print "Buzz";
              else print i;
            }"""
        self.assertEqual(out(src), ["1", "2", "Fizz", "4", "Buzz", "Fizz", "7", "8", "Fizz", "Buzz", "11", "Fizz", "13", "14", "FizzBuzz"])

    def test_bubble_sort_on_a_list(self):
        src = """
            fun sort(xs) {
              var n = len(xs);
              for (var i = 0; i < n; i = i + 1) {
                for (var j = 0; j < n - i - 1; j = j + 1) {
                  if (xs[j] > xs[j + 1]) { var t = xs[j]; xs[j] = xs[j + 1]; xs[j + 1] = t; }
                }
              }
              return xs;
            }
            print sort([5, 2, 9, 1, 5, 6, -3]);"""
        self.assertEqual(out(src), ["[-3, 1, 2, 5, 5, 6, 9]"])

    def test_sieve_of_eratosthenes_and_gcd(self):
        src = """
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
            print gcd(48, 18);"""
        self.assertEqual(out(src), ["[2, 3, 5, 7, 11, 13, 17, 19, 23, 29]", "6"])

    def test_string_building_and_join(self):
        src = """
            fun join(xs, sep) { var s = ""; for (var i = 0; i < len(xs); i = i + 1) { if (i > 0) s = s + sep; s = s + str(xs[i]); } return s; }
            print join([1, 2, 3], ", ");"""
        self.assertEqual(out(src), ["1, 2, 3"])

    def test_comments_and_whitespace_are_ignored(self):
        self.assertEqual(out("// leading\nprint 1; // trailing\n\n\t print 2;   \r\n// end"), ["1", "2"])


class ErrorTest(Base):
    def test_runtime_errors_carry_kind_line_and_output(self):
        e = self.fails("print 1;\nprint 2;\nprint 1 + \"a\";\nprint 3;", "runtime", 3, r"Operands must")
        self.assertEqual(e.output, ["1", "2"])

    def test_runtime_error_catalogue(self):
        f = self.fails
        f("print x;", "runtime", 1, r"Undefined variable")
        f("\n\nx = 1;", "runtime", 3, r"Undefined variable")
        f("print 1 / 0;", "runtime", 1, r"Division by zero")
        f("print 5 % 0;", "runtime", 1, r"Division by zero")
        f('var a = "s"; a();', "runtime", 1, r"Can only call functions")
        f("fun f(a, b) {} f(1);", "runtime", 1, r"Expected 2 arguments but got 1")
        f("print len();", "runtime", 1, r"Expected 1 arguments but got 0")
        f("print [1, 2][5];", "runtime", 1, r"out of range")
        f("print [1][-1];", "runtime", 1, r"out of range")
        f("print [1][0.5];", "runtime", 1, r"integer")
        f("var x = 5; x[0] = 1;", "runtime", 1, r"list")
        f('print "a" - 1;', "runtime", 1, r"Operands must")
        f('print -"a";', "runtime", 1, r"Operand must")
        f('print 1 < "a";', "runtime", 1, r"Operands must")
        f("print nil + nil;", "runtime", 1, r"Operands must")
        f("pop([]);", "runtime", 1, r"empty")
        f("push(1, 2);", "runtime", 1, r"list")
        f("print len(5);", "runtime", 1, r"string or list")
        f("fun f() { return g(); }\nfun g() { return 1 / 0; }\nf();", "runtime", 2, r"Division by zero")

    def test_syntax_errors_are_reported_before_anything_runs(self):
        cases = [
            ('print "before"; print 1 +;', 1),
            ('print "before";\nvar = 5;', 2),
            ("print 1", 1),
            ("print (1 + 2;", 1),
            ("{ print 1;", 1),
            ("print 1;\n1 = 2;", 2),
            ("fun f( { }", 1),
            ("if 1 print 2;", 1),
            ("return 5;", 1),
            ("print @;", 1),
            ('print "oops;', 1),
            ("[1, 2;", 1),
        ]
        for src, line in cases:
            with self.subTest(src=src):
                with self.assertRaises(m.LangError) as ctx:
                    m.run(src)
                e = ctx.exception
                self.assertEqual(e.kind, "syntax", src)
                self.assertEqual(e.line, line, f"{src!r}: {e.message}")
                self.assertEqual(e.output, [], "nothing may run when the program does not parse")


class SandboxTest(Base):
    def test_infinite_loops_hit_the_step_limit(self):
        self.fails("while (true) {}", "limit", max_steps=10_000)
        self.fails("for (;;) { var x = 1; }", "limit", max_steps=10_000)
        e = self.fails("var i = 0; while (true) { i = i + 1; print i; }", "limit", max_steps=500)
        self.assertTrue(0 < len(e.output) < 500)

    def test_runaway_recursion_hits_the_call_depth_limit(self):
        self.fails("fun f() { return f(); } f();", "limit", 1)
        self.fails("fun f(n) { return f(n + 1); } f(0);", "limit", max_depth=50)

    def test_deep_recursion_within_the_limit_works(self):
        self.assertEqual(out("fun sum(n) { if (n == 0) return 0; return n + sum(n - 1); } print sum(100);"), ["5050"])
        self.assertEqual(out("fun sum(n) { if (n == 0) return 0; return n + sum(n - 1); } print sum(500);", max_depth=1000), ["125250"])

    def test_a_loop_of_a_few_thousand_iterations_fits_the_default_budget(self):
        self.assertEqual(out("var s = 0; for (var i = 0; i < 5000; i = i + 1) s = s + i; print s;"), ["12497500"])

    def test_scripts_cannot_reach_host_internals(self):
        self.fails("print __class__;", "runtime", 1, r"Undefined variable")
        self.fails("print __dict__;", "runtime", 1, r"Undefined variable")
        self.fails("var __import__ = 1; print __import__; print __builtins__;", "runtime", 1, r"Undefined variable")
        self.fails("print constructor;", "runtime", 1, r"Undefined variable")
        self.fails("print __proto__;", "runtime", 1, r"Undefined variable")
        self.fails("var toString = 1; print toString; print hasOwnProperty;", "runtime", 1, r"Undefined variable")

    def test_the_host_recursion_limit_is_restored(self):
        before = sys.getrecursionlimit()
        out("fun sum(n) { if (n == 0) return 0; return n + sum(n - 1); } print sum(500);", max_depth=1000)
        self.assertEqual(sys.getrecursionlimit(), before)


if __name__ == "__main__":
    unittest.main()
