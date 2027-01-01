import os
import random
import re
import sys
import time
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)


def matches(pattern, text):
    return lesson.compile_pattern(pattern).search(text)


class SyntaxTests(unittest.TestCase):
    def test_literals_match_anywhere_in_the_text(self):
        self.assertTrue(matches("abc", "abc"))
        self.assertTrue(matches("abc", "xxabcxx"))
        self.assertFalse(matches("abc", "ab"))
        self.assertFalse(matches("abc", "acb"))

    def test_the_empty_pattern_matches_every_text(self):
        self.assertTrue(matches("", ""))
        self.assertTrue(matches("", "abc"))

    def test_dot_matches_one_character_except_newline(self):
        self.assertTrue(matches("a.c", "abc"))
        self.assertFalse(matches("a.c", "ac"))
        self.assertFalse(matches("a.c", "a\nc"))
        self.assertTrue(matches("^.$", "\U0001F600"))
        self.assertFalse(matches("^..$", "\U0001F600"))

    def test_star_plus_and_question_mark(self):
        self.assertTrue(matches("^ab*c$", "ac"))
        self.assertTrue(matches("^ab*c$", "abbbc"))
        self.assertFalse(matches("^ab+c$", "ac"))
        self.assertTrue(matches("^ab+c$", "abc"))
        self.assertTrue(matches("^ab?c$", "abc"))
        self.assertFalse(matches("^ab?c$", "abbc"))

    def test_alternation_has_lowest_precedence_and_groups_override_it(self):
        self.assertTrue(matches("^ab|cd$", "abzz"))
        self.assertTrue(matches("^ab|cd$", "zzcd"))
        self.assertTrue(matches("^ab|cd$", "abcd"))
        self.assertFalse(matches("^(ab|cd)$", "abcd"))
        self.assertTrue(matches("^(ab|cd)$", "cd"))
        self.assertTrue(matches("^(a|b|c)+$", "abcabc"))
        self.assertFalse(matches("^(a|b|c)+$", "abxabc"))

    def test_empty_branches_and_empty_groups_are_allowed(self):
        self.assertTrue(matches("^a|$", ""))
        self.assertTrue(matches("^(|a)b$", "b"))
        self.assertTrue(matches("^(|a)b$", "ab"))
        self.assertTrue(matches("^()a$", "a"))
        self.assertTrue(matches("^a(b|)$", "a"))

    def test_anchors_only_match_at_the_ends_of_the_whole_text(self):
        self.assertTrue(matches("^abc", "abcd"))
        self.assertFalse(matches("^abc", "xabc"))
        self.assertTrue(matches("abc$", "xabc"))
        self.assertFalse(matches("abc$", "abcx"))
        self.assertTrue(matches("^$", ""))
        self.assertFalse(matches("^$", "a"))
        self.assertFalse(matches("^$", "\n"), "no multiline mode, and $ does not match before a final newline")
        self.assertFalse(matches("a$", "a\n"))
        self.assertFalse(matches("a^b", "ab"))
        self.assertFalse(matches("a$b", "ab"))
        self.assertTrue(matches("(^a|b)c", "xbc"))
        self.assertFalse(matches("(^a|b)c", "xac"))

    def test_a_backslash_makes_the_next_character_literal(self):
        self.assertTrue(matches("^a\\.b$", "a.b"))
        self.assertFalse(matches("^a\\.b$", "axb"))
        self.assertTrue(matches("^\\*+$", "***"))
        self.assertTrue(matches("^\\(a\\)$", "(a)"))
        self.assertTrue(matches("^a\\|b$", "a|b"))
        self.assertFalse(matches("^a\\|b$", "a"))
        self.assertTrue(matches("^\\\\$", "\\"))
        self.assertTrue(matches("\\^a", "x^a"))
        self.assertTrue(matches("a\\$", "a$"))
        self.assertTrue(matches("^\\n$", "n"), "an escaped letter is just that letter")

    def test_a_group_can_be_repeated_and_nested(self):
        self.assertTrue(matches("^(ab)+$", "ababab"))
        self.assertFalse(matches("^(ab)+$", "ababa"))
        self.assertTrue(matches("^((a|b)c)*$", "acbcac"))
        self.assertTrue(matches("^(a*)*$", "aaaa"))
        self.assertTrue(matches("^(a*)+$", ""))
        self.assertTrue(matches("^(a?)*b$", "aab"))
        self.assertTrue(matches("^((a))$", "a"))

    def test_the_same_compiled_matcher_can_be_used_repeatedly(self):
        m = lesson.compile_pattern("^a+b$")
        self.assertTrue(m.search("aab"))
        self.assertFalse(m.search("b"))
        self.assertTrue(m.search("aab"))
        self.assertFalse(m.search("aabb"))


class ErrorTests(unittest.TestCase):
    def test_syntax_errors_raise_pattern_error_with_position(self):
        cases = [
            ("*", 0), ("?", 0), ("+a", 0), ("a|*", 2), ("a|?b", 2), ("(*)", 1),
            ("a**", 2), ("a+?", 2), ("^*", 1), ("$+", 1),
            ("(a", 2), ("((", 2), ("(a|b", 4), ("a)", 1), ("(a))", 3), (")", 0),
            ("\\", 0), ("ab\\", 2),
        ]
        for pattern, position in cases:
            with self.subTest(pattern=pattern):
                with self.assertRaises(lesson.PatternError) as ctx:
                    lesson.compile_pattern(pattern)
                self.assertEqual(ctx.exception.position, position)

    def test_positions_count_code_points(self):
        with self.assertRaises(lesson.PatternError) as ctx:
            lesson.compile_pattern("\U0001F600\U0001F600*+")
        self.assertEqual(ctx.exception.position, 3)

    def test_pattern_error_is_an_exception_with_a_readable_message(self):
        with self.assertRaises(Exception) as ctx:
            lesson.compile_pattern("a)")
        self.assertIsInstance(ctx.exception, lesson.PatternError)
        self.assertIn("1", str(ctx.exception))


PATTERNS = [
    "a", "ab", "a*", "a+", "a?", "a*b", "a+b", "a?b", "^a*$", "^a+$", "^a?$",
    "a|b", "ab|cd", "^(a|b)*$", "^(a|b)+c$", "(ab)*", "(ab)+", "^(ab)*$", "^(ab|a)(bc|c)?$",
    ".", "^.$", "^..$", ".*", "^.*$", "^.+$", "a.b", "a.*b", "^a.*b$", ".*a.*b.*",
    "(a*)*", "(a*)*b", "^(a*)*b$", "^(a*)+$", "(a|b*)*c", "^(a?)*a$", "^(a|aa)+$", "^(a+)+$",
    "(|a)b", "^(|a|b)+$", "()", "^()$", "a(b|)c",
    "^", "$", "^$", "^^a", "a$$", "a^b", "(^a)b", "a(b$)",
    "\\.", "\\*", "a\\+b", "\\(a\\)", "\\|", "\\\\", "\\^", "\\$", "^\\.*$",
    "x(a|b)*y", "(a|b)(c|d)(e|f)", "((a|b)(c|d))+", "(a(b(c)?)?)+",
    "ab*c?d+e", "(abc|abd)+x?", "a*a*a*b", "(a|b)*abb",
]

INPUTS = [
    "", "a", "b", "c", "ab", "ba", "abc", "abd", "aab", "abb", "aaa", "aaab", "abab", "ababab",
    "abcabc", "cd", "abcd", "abbc", "xaby", "xaabby", "xy", "a.b", ".", "***", "(a)", "a|b", "\\",
    "^", "$", "a+b", "aabbaabb", "acbdce", "abcabd", "abcabdx", "bbbabb", "aXb", " ", "ab ab",
    "é", "aéb", "\U0001F600", "a\U0001F600b",
]


class BuiltinComparisonTests(unittest.TestCase):
    def test_agrees_with_re_on_a_table_of_patterns_and_inputs(self):
        checked = 0
        for p in PATTERNS:
            builtin = re.compile(p, re.S)
            m = lesson.compile_pattern(p)
            for s in INPUTS:
                self.assertEqual(m.search(s), builtin.search(s) is not None, f"pattern {p!r} on {s!r}")
                checked += 1
        self.assertGreater(checked, 2000)

    def test_agrees_with_re_on_random_patterns(self):
        rng = random.Random(12345)

        def quant():
            return rng.choice("*+?")

        def literal():
            return rng.choice(["a", "b", "c", "."])

        def gen(depth):
            if depth == 0:
                return literal()
            k = rng.randrange(5)
            if k == 0:
                return gen(depth - 1) + gen(depth - 1)
            if k == 1:
                return f"({gen(depth - 1)}|{gen(depth - 1)})"
            if k == 2:
                return f"({gen(depth - 1)}){quant()}"
            if k == 3:
                return literal() + quant()
            return literal()

        for _ in range(300):
            p = gen(3)
            if rng.random() < 0.3:
                p = "^" + p
            if rng.random() < 0.3:
                p = p + "$"
            builtin = re.compile(p, re.S)
            m = lesson.compile_pattern(p)
            for _ in range(20):
                s = "".join(rng.choice("abc") for _ in range(rng.randrange(9)))
                self.assertEqual(m.search(s), builtin.search(s) is not None, f"pattern {p!r} on {s!r}")


class LinearTimeTests(unittest.TestCase):
    def test_nested_star_on_5000_characters_finishes_fast(self):
        m = lesson.compile_pattern("(a*)*b")
        start = time.monotonic()
        self.assertFalse(m.search("a" * 5000))
        elapsed = time.monotonic() - start
        self.assertLess(elapsed, 5.0)
        self.assertTrue(m.search("a" * 5000 + "b"))

    def test_other_backtracking_bombs_stay_fast(self):
        cases = [
            ("^(a+)+$", "a" * 5000 + "!", False),
            ("^(a|aa)+$", "a" * 5000 + "b", False),
            ("^(a|a)*$", "a" * 5000 + "b", False),
            ("(x+x+)+y", "x" * 5000, False),
            ("^(a?)*a$", "a" * 5000, True),
        ]
        start = time.monotonic()
        for pattern, text, want in cases:
            with self.subTest(pattern=pattern):
                self.assertEqual(matches(pattern, text), want)
        self.assertLess(time.monotonic() - start, 15.0)


if __name__ == "__main__":
    unittest.main()
