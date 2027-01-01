import copy
import os
import re
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)
tokenize, parse, evaluate, FilterError = lesson.tokenize, lesson.parse, lesson.evaluate, lesson.FilterError


def summary(src):
    return [(t.type, t.value) for t in tokenize(src)]


def where(tok):
    return (tok.offset, tok.line, tok.column)


class TokenizerTests(unittest.TestCase):
    def test_tokens_carry_type_value_offset_line_and_column(self):
        tokens = tokenize('status = "open"')
        self.assertEqual(
            [(t.type, t.value, t.offset, t.line, t.column) for t in tokens],
            [
                ("ident", "status", 0, 1, 1),
                ("op", "=", 7, 1, 8),
                ("string", "open", 9, 1, 10),
                ("eof", None, 15, 1, 16),
            ],
        )

    def test_every_kind_of_token(self):
        self.assertEqual(
            summary("a.b != 1.5 and not x in [true, null, -3] or (y <= 2)"),
            [
                ("ident", "a.b"), ("op", "!="), ("number", 1.5), ("keyword", "and"), ("keyword", "not"),
                ("ident", "x"), ("keyword", "in"), ("punct", "["), ("keyword", "true"), ("punct", ","),
                ("keyword", "null"), ("punct", ","), ("number", -3), ("punct", "]"), ("keyword", "or"),
                ("punct", "("), ("ident", "y"), ("op", "<="), ("number", 2), ("punct", ")"), ("eof", None),
            ],
        )
        self.assertEqual(
            summary("< <= > >= = !="),
            [("op", "<"), ("op", "<="), ("op", ">"), ("op", ">="), ("op", "="), ("op", "!="), ("eof", None)],
        )

    def test_empty_and_whitespace_only_input_give_just_the_end_token(self):
        self.assertEqual([(t.type, t.value, t.offset, t.line, t.column) for t in tokenize("")],
                         [("eof", None, 0, 1, 1)])
        self.assertEqual(where(tokenize("  \n ")[0]), (4, 2, 2))

    def test_line_and_column_restart_after_a_newline(self):
        tokens = tokenize("a = 1\n  and b = 2")
        and_tok = next(t for t in tokens if t.value == "and")
        self.assertEqual(where(and_tok), (8, 2, 3))
        two = tokens[-2]
        self.assertEqual((two.value, *where(two)), (2, 16, 2, 11))

    def test_offsets_and_columns_count_code_points(self):
        tokens = tokenize('name = "\U0001F600" and x')
        self.assertEqual(tokens[2].value, "\U0001F600")
        self.assertEqual((tokens[3].value, tokens[3].offset, tokens[3].column), ("and", 11, 12))

    def test_string_escapes(self):
        self.assertEqual(tokenize(r'"a\"b\\c\n\t\r\b\f\/"')[0].value, 'a"b\\c\n\t\r\b\f/')
        self.assertEqual(tokenize(r'"\u0041\u00e9"')[0].value, "A\u00e9")
        self.assertEqual(tokenize(r'"\ud83d\ude00"')[0].value, "\U0001F600")
        self.assertEqual(tokenize('""')[0].value, "")
        self.assertEqual(tokenize('"tab\there"')[0].value, "tab\there")

    def test_numbers(self):
        self.assertEqual(
            summary("0 7 -12 3.25 0.5 -0.5"),
            [("number", 0), ("number", 7), ("number", -12), ("number", 3.25), ("number", 0.5),
             ("number", -0.5), ("eof", None)],
        )

    def test_keywords_are_whole_words(self):
        self.assertEqual(
            summary("android order in_stock nullable truely a.b.c _x1 true.x"),
            [("ident", "android"), ("ident", "order"), ("ident", "in_stock"), ("ident", "nullable"),
             ("ident", "truely"), ("ident", "a.b.c"), ("ident", "_x1"), ("ident", "true.x"), ("eof", None)],
        )
        self.assertEqual(summary("AND"), [("ident", "AND"), ("eof", None)])

    def test_tokenize_errors(self):
        cases = [
            ("a = #", "unexpected character '#'", 1, 5),
            ('a = "abc', "unterminated string", 1, 5),
            ('a = "ab\nc"', "unterminated string", 1, 5),
            ('a = "abc\\', "unterminated string", 1, 5),
            ('a = "x\\q"', "invalid escape \\q", 1, 7),
            ('a = "\\u12G4"', "invalid \\u escape", 1, 6),
            ('a = "\\u12"', "invalid \\u escape", 1, 6),
            ('"\\ud83d"', "invalid \\u escape", 1, 2),
            ('"\\ude00"', "invalid \\u escape", 1, 2),
            ("a = 01", "invalid number", 1, 5),
            ("a = 1.", "invalid number", 1, 5),
            ("a = 1.2.3", "invalid number", 1, 5),
            ("a = 12abc", "invalid number", 1, 5),
            ("a = -", "unexpected character '-'", 1, 5),
            ("a = - 1", "unexpected character '-'", 1, 5),
            ("a! 1", "unexpected character '!'", 1, 2),
            ("a..b = 1", "invalid identifier", 1, 1),
            ("x and a. = 1", "invalid identifier", 1, 7),
            ("a.1 = 1", "invalid identifier", 1, 1),
            ("caf\u00e9 = 1", "unexpected character '\u00e9'", 1, 4),
            ("a = 1\n and b = @", "unexpected character '@'", 2, 10),
            ("\U0001F600 = 1", "unexpected character '\U0001F600'", 1, 1),
        ]
        for src, fragment, line, column in cases:
            with self.subTest(src=src):
                with self.assertRaises(FilterError) as ctx:
                    tokenize(src)
                err = ctx.exception
                self.assertIn(fragment, str(err))
                self.assertEqual((err.line, err.column), (line, column))
                self.assertTrue(str(err).endswith(f"at line {line} column {column}"), str(err))

    def test_filter_error_carries_the_offset(self):
        with self.assertRaises(FilterError) as ctx:
            tokenize("a = 1\n and b = @")
        self.assertEqual(ctx.exception.offset, 15)
        self.assertEqual(str(ctx.exception), "unexpected character '@' at line 2 column 10")


def cmp(field, op, value):
    return {"type": "cmp", "field": field, "op": op, "value": value}


def and_(left, right):
    return {"type": "and", "left": left, "right": right}


def or_(left, right):
    return {"type": "or", "left": left, "right": right}


def not_(operand):
    return {"type": "not", "operand": operand}


def in_(field, values):
    return {"type": "in", "field": field, "values": values}


class ParserTests(unittest.TestCase):
    def test_comparison_and_in_nodes(self):
        self.assertEqual(parse('status = "open"'), cmp("status", "=", "open"))
        self.assertEqual(parse("n >= -2.5"), cmp("n", ">=", -2.5))
        self.assertEqual(parse("a.b != null"), cmp("a.b", "!=", None))
        self.assertEqual(parse("ok = true"), cmp("ok", "=", True))
        self.assertEqual(parse('tag in ["a", "b"]'), in_("tag", ["a", "b"]))
        self.assertEqual(parse("tag in []"), in_("tag", []))
        self.assertEqual(parse("x in [1, null, false]"), in_("x", [1, None, False]))

    def test_and_binds_tighter_than_or(self):
        self.assertEqual(parse("a = 1 or b = 2 and c = 3"),
                         or_(cmp("a", "=", 1), and_(cmp("b", "=", 2), cmp("c", "=", 3))))
        self.assertEqual(parse("a = 1 and b = 2 or c = 3"),
                         or_(and_(cmp("a", "=", 1), cmp("b", "=", 2)), cmp("c", "=", 3)))

    def test_and_and_or_are_left_associative(self):
        self.assertEqual(parse("a = 1 or b = 2 or c = 3"),
                         or_(or_(cmp("a", "=", 1), cmp("b", "=", 2)), cmp("c", "=", 3)))
        self.assertEqual(parse("a = 1 and b = 2 and c = 3"),
                         and_(and_(cmp("a", "=", 1), cmp("b", "=", 2)), cmp("c", "=", 3)))

    def test_not_binds_tighter_than_and(self):
        self.assertEqual(parse("not a = 1 and b = 2"), and_(not_(cmp("a", "=", 1)), cmp("b", "=", 2)))
        self.assertEqual(parse("not not a = 1"), not_(not_(cmp("a", "=", 1))))
        self.assertEqual(parse("not (a = 1 or b = 2)"), not_(or_(cmp("a", "=", 1), cmp("b", "=", 2))))

    def test_parentheses_override_precedence_and_leave_no_node(self):
        self.assertEqual(parse("(a = 1 or b = 2) and c = 3"),
                         and_(or_(cmp("a", "=", 1), cmp("b", "=", 2)), cmp("c", "=", 3)))
        self.assertEqual(parse("((a = 1))"), cmp("a", "=", 1))

    def test_the_documented_example(self):
        self.assertEqual(
            parse('status = "open" and (priority > 2 or tag in ["a","b"])'),
            and_(cmp("status", "=", "open"), or_(cmp("priority", ">", 2), in_("tag", ["a", "b"]))),
        )

    def test_whitespace_including_newlines_is_free(self):
        self.assertEqual(parse("\n a\t=\r\n1\n"), cmp("a", "=", 1))
        self.assertEqual(parse("a=1 and(b=2)"), and_(cmp("a", "=", 1), cmp("b", "=", 2)))

    def test_parse_errors(self):
        cases = [
            ("", "end of input", 1, 1),
            ("   ", "end of input", 1, 4),
            ("status =", "end of input", 1, 9),
            ("(a = 1", "end of input", 1, 7),
            ("a = 1 b = 2", "expected", 1, 7),
            ("a = b", "expected", 1, 5),
            ("a in 1", "expected", 1, 6),
            ("a in [1,]", "expected", 1, 9),
            ("a in [1 2]", "expected", 1, 9),
            ('a in ["x"', "end of input", 1, 10),
            ("a = 1)", "expected", 1, 6),
            ("and a = 1", "expected", 1, 1),
            ("()", "expected", 1, 2),
            ("a 1", "expected", 1, 3),
            ("a", "end of input", 1, 2),
            ("a = 1 and", "end of input", 1, 10),
            ("a = 1 and or b = 2", "expected", 1, 11),
            ("a = = 1", "expected", 1, 5),
            ("a == 1", "expected", 1, 4),
            ("not", "end of input", 1, 4),
            ("a = 1 and\n  b =", "end of input", 2, 6),
            ("a = 1\n\n  b = 2", "expected", 3, 3),
            ("a = #", "unexpected character '#'", 1, 5),
        ]
        for src, fragment, line, column in cases:
            with self.subTest(src=src):
                with self.assertRaises(FilterError) as ctx:
                    parse(src)
                err = ctx.exception
                self.assertIn(fragment, str(err))
                self.assertEqual((err.line, err.column), (line, column))
                self.assertTrue(str(err).endswith(f"at line {line} column {column}"), str(err))

    def test_a_found_token_is_named_in_the_message(self):
        with self.assertRaisesRegex(FilterError, r"expected .*found identifier b at line 1 column 7"):
            parse("a = 1 b = 2")
        with self.assertRaisesRegex(FilterError, r"found '\)'"):
            parse("a = 1)")
        with self.assertRaisesRegex(FilterError, "found identifier b"):
            parse("a = b")

    def test_nesting_up_to_100_levels_parses_level_101_is_refused(self):
        def nest(n):
            return "(" * n + "a = 1" + ")" * n

        self.assertEqual(parse(nest(100)), cmp("a", "=", 1))
        with self.assertRaises(FilterError) as ctx:
            parse(nest(101))
        self.assertIn("nesting too deep", str(ctx.exception))
        self.assertEqual(ctx.exception.column, 101)
        self.assertEqual(parse("not " * 100 + "a = 1")["type"], "not")
        with self.assertRaisesRegex(FilterError, "nesting too deep at line 1 column 401"):
            parse("not " * 101 + "a = 1")
        with self.assertRaisesRegex(FilterError, "nesting too deep"):
            parse("(" * 50_000)

    def test_a_long_flat_chain_parses(self):
        src = " or ".join(f"a = {i}" for i in range(300))
        ast = parse(src)
        self.assertEqual(ast["type"], "or")
        self.assertTrue(evaluate(ast, {"a": 299}))
        self.assertFalse(evaluate(ast, {"a": 300}))

    def test_why_a_regular_expression_is_not_enough(self):
        # A regex can match balanced parentheses only up to a depth fixed when it is written.
        def balanced(depth):
            inner = "[^()]*"
            for _ in range(depth):
                inner = f"(?:[^()]|\\({inner}\\))*"
            return re.compile(f"^{inner}$")

        def nest(n):
            return "(" * n + "x" + ")" * n

        re3 = balanced(3)
        self.assertTrue(re3.match(nest(3)))
        self.assertFalse(re3.match(nest(4)), "depth 4 is balanced but this regex cannot see it")
        self.assertTrue(balanced(4).match(nest(4)))
        # The recursive-descent parser has no such limit below MAX_DEPTH.
        parse(nest(4).replace("x", "a = 1"))
        parse(nest(60).replace("x", "a = 1"))


RECORD = {
    "status": "open",
    "priority": 3,
    "tag": "a",
    "done": False,
    "note": None,
    "score": 1.5,
    "user": {"name": "ann", "age": 30, "address": {"city": "Oslo"}},
    "list": [1, 2],
}


def run(src, record=RECORD):
    return evaluate(parse(src), record)


class EvaluatorTests(unittest.TestCase):
    def test_the_documented_example_against_records(self):
        src = 'status = "open" and (priority > 2 or tag in ["a","b"])'
        self.assertIs(run(src), True)
        self.assertIs(run(src, {"status": "open", "priority": 1, "tag": "b"}), True)
        self.assertIs(run(src, {"status": "open", "priority": 1, "tag": "c"}), False)
        self.assertIs(run(src, {"status": "closed", "priority": 9, "tag": "a"}), False)
        self.assertIs(run(src, {}), False)

    def check(self, table, record=RECORD):
        for src, want in table:
            with self.subTest(src=src):
                self.assertIs(run(src, record), want)

    def test_equality(self):
        self.check([
            ('status = "open"', True),
            ('status = "Open"', False),
            ('status != "open"', False),
            ('status != "closed"', True),
            ("priority = 3", True),
            ("priority = 3.0", True),
            ("score = 1.5", True),
            ("done = false", True),
            ("done = 0", False),
            ('priority = "3"', False),
            ("priority = true", False),
        ])

    def test_ordering_compares_numbers_with_numbers_and_strings_with_strings(self):
        self.check([
            ("priority > 2", True),
            ("priority > 3", False),
            ("priority >= 3", True),
            ("priority < 4", True),
            ("priority <= 2", False),
            ("score < 2", True),
            ('status < "pen"', True),
            ('status > "pen"', False),
            ('status >= "open"', True),
            ('priority > "2"', False),
            ('priority < "2"', False),
            ("status > 1", False),
            ("done > 0", False),
            ("done < true", False),
        ])

    def test_strings_order_by_code_point(self):
        self.assertIs(run('s < "b"', {"s": "a"}), True)
        self.assertIs(run('s < "\\uffff"', {"s": "\U0001F600"}), False)
        self.assertIs(run('s > "\\uffff"', {"s": "\U0001F600"}), True)
        self.assertIs(run('s < "ab"', {"s": "a"}), True)

    def test_missing_fields_behave_like_null(self):
        self.check([
            ('nothing = "x"', False),
            ('nothing != "x"', True),
            ("nothing = null", True),
            ("note = null", True),
            ("note != null", False),
            ("status = null", False),
            ("nothing > 1", False),
            ("nothing < 1", False),
            ("nothing in [1, 2]", False),
            ("nothing in [null]", True),
            ("not nothing > 1", True),
        ])

    def test_in_uses_the_same_equality_as_equals(self):
        self.check([
            ('tag in ["a", "b"]', True),
            ('tag in ["b", "c"]', False),
            ("tag in []", False),
            ("priority in [1, 2, 3]", True),
            ('priority in ["3"]', False),
            ("done in [false]", True),
            ("done in [0]", False),
        ])

    def test_dotted_names_look_inside_nested_records(self):
        self.check([
            ('user.name = "ann"', True),
            ("user.age >= 18", True),
            ('user.address.city = "Oslo"', True),
            ("user.address.zip = null", True),
            ("user.name.first = null", True),
            ("status.length = 4", False),
            ("nothing.at.all = null", True),
            ("list.length = 2", False),
        ])

    def test_not_and_or(self):
        self.check([
            ('not status = "closed"', True),
            ('not (status = "open" and priority = 3)', False),
            ("not not done = false", True),
            ('status = "closed" or priority = 3', True),
            ('status = "closed" or priority = 4', False),
            ('status = "open" and priority = 4', False),
            ('priority = 3 or status = "closed" and done = true', True),
            ('(priority = 3 or status = "closed") and done = true', False),
        ])

    def test_the_result_is_a_real_boolean(self):
        for src in ("a = 1", "a = 1 and b = 2", "a = 1 or b = 2", "not a = 1", "a in [1]", "a < 2"):
            with self.subTest(src=src):
                self.assertIsInstance(run(src, {"a": 1, "b": 2}), bool)

    def test_evaluate_does_not_change_the_tree_and_can_be_repeated(self):
        ast = parse("a = 1 and b in [2, 3]")
        before = copy.deepcopy(ast)
        self.assertTrue(evaluate(ast, {"a": 1, "b": 2}))
        self.assertFalse(evaluate(ast, {"a": 1, "b": 4}))
        self.assertTrue(evaluate(ast, {"a": 1, "b": 3}))
        self.assertEqual(ast, before)

    def test_and_and_or_do_not_depend_on_the_right_side(self):
        self.assertIs(run("priority = 3 or nothing > 1"), True)
        self.assertIs(run("priority = 4 and nothing > 1"), False)


if __name__ == "__main__":
    unittest.main()
