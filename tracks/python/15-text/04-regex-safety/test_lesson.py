import itertools
import json
import os
import re
import subprocess
import sys
import time
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)
analyze = lesson.analyze
validate = lesson.validate
PatternError = lesson.PatternError


def summary(pattern):
    return [f"{f.kind}@{f.position}" for f in analyze(pattern)]


class AnalyzeTests(unittest.TestCase):
    def test_safe_patterns_have_no_findings(self):
        for p in [
            "", "abc", "^a+$", "(ab)*", "(ab+)*", "(a|b)*", "(a|b)*c", "(a+)?", "(a+){3}", "a*b*a*",
            r"\d{3}-\d{4}", r"\d+\.\d+", r"(\d+,)*\d+", r"^[a-z]+@[a-z]+\.[a-z]{2,}$",
            r"(?:\w+\s)*\w*", "x{2,}y", r"\d*\D*", r"\w*\s*", "[a-c]*[d-f]*", "[^a]*a*", "a{2,3}a{2,3}",
            "a{,3}", "a{x", "(a|b|c)+", "(a|bc)+",
        ]:
            with self.subTest(pattern=p):
                self.assertEqual(summary(p), [])

    def test_a_quantified_group_that_can_restart_where_it_ended_is_a_nested_quantifier(self):
        cases = {
            "(a+)+": "nested-quantifier@4",
            "(a*)*": "nested-quantifier@4",
            "(.*)*": "nested-quantifier@4",
            r"(\w+\s?)*": "nested-quantifier@8",
            "(a+){2,}": "nested-quantifier@4",
            "(?:a+)+": "nested-quantifier@6",
            r"([a-z]+\d*)+": "nested-quantifier@11",
            r"^(\s*\w+\s*)+$": "nested-quantifier@12",
            "^(.*,)*$": "nested-quantifier@6",
        }
        for pattern, expected in cases.items():
            with self.subTest(pattern=pattern):
                self.assertEqual(summary(pattern), [expected])

    def test_every_enclosing_unbounded_repeat_is_reported_sorted_by_position(self):
        self.assertEqual(summary("((a+)+)+"), ["nested-quantifier@5", "nested-quantifier@7"])

    def test_findings_carry_a_reason(self):
        (finding,) = analyze("(a+)+")
        self.assertEqual(finding.kind, "nested-quantifier")
        self.assertEqual(finding.position, 4)
        self.assertIsInstance(finding.reason, str)
        self.assertGreater(len(finding.reason), 10)

    def test_an_alternation_whose_branches_start_alike_is_an_overlapping_alternation(self):
        cases = {
            "(a|a)*": "overlapping-alternation@5",
            "(a|aa)+": "overlapping-alternation@6",
            "(a|b|ab)*": "overlapping-alternation@8",
            "(a|[ab])+": "overlapping-alternation@8",
            r"(?:x|\w)*": "overlapping-alternation@8",
        }
        for pattern, expected in cases.items():
            with self.subTest(pattern=pattern):
                self.assertEqual(summary(pattern), [expected])

    def test_alternatives_that_start_differently_or_a_bounded_repeat_are_safe(self):
        self.assertEqual(summary("(ab|cd)*"), [])
        self.assertEqual(summary("(a|a){2}"), [])
        self.assertEqual(summary("(a|a)?"), [])

    def test_adjacent_unbounded_repeats_that_share_characters(self):
        cases = {
            ".*.*": ["adjacent-overlap@3"],
            "a*a*": ["adjacent-overlap@3"],
            "x+x+y": ["adjacent-overlap@3"],
            r"\d+\d+": ["adjacent-overlap@5"],
            r"\d+\d+\d+": ["adjacent-overlap@5", "adjacent-overlap@8"],
            "a{2,}a{2,}": ["adjacent-overlap@6"],
            "[a-z]*[a-c]+": ["adjacent-overlap@11"],
            ".*n*": ["adjacent-overlap@3"],
            r".*\.*": ["adjacent-overlap@4"],
        }
        for pattern, expected in cases.items():
            with self.subTest(pattern=pattern):
                self.assertEqual(summary(pattern), expected)

    def test_repeats_that_are_not_adjacent_unbounded_repeats(self):
        for p in ["a*", ".*,.*", "a*a", "a?a?"]:
            with self.subTest(pattern=p):
                self.assertEqual(summary(p), [])

    def test_several_kinds_are_sorted_by_position_then_kind(self):
        self.assertEqual(summary("(x+x+)+y"), ["adjacent-overlap@4", "nested-quantifier@6"])

    def test_character_classes_are_compared_by_their_characters(self):
        cases = {
            "[a-c]*[c-e]*": ["adjacent-overlap@11"],
            "[^a]*[^b]*": ["adjacent-overlap@9"],
            r"\w*\W*": [],
            r"\s*\S*": [],
            "[a-]*-*": ["adjacent-overlap@6"],
            r"[a\]b]*\]*": ["adjacent-overlap@9"],
            r"[\d_]*\w*": ["adjacent-overlap@8"],
            "(\u00e9|\u00e8)*": [],
            "(\U0001F600+)+": ["nested-quantifier@4"],
        }
        for pattern, expected in cases.items():
            with self.subTest(pattern=pattern):
                self.assertEqual(summary(pattern), expected)

    def test_positions_count_code_points(self):
        self.assertEqual(summary("\U0001F600\U0001F600(a+)+"), ["nested-quantifier@6"])


class SyntaxErrorTests(unittest.TestCase):
    def test_invalid_patterns_raise_pattern_error_with_a_position(self):
        cases = [
            ("(", 1), ("(a|b", 4), ("a)", 1), ("(a))", 3),
            ("*", 0), ("a|*", 2), ("(*)", 1), ("a**", 2), ("a+?", 2), ("^*", 1), ("a$+", 2),
            ("{2}", 0), ("a{2}{3}", 4),
            ("ab\\", 2), ("[abc", 0), ("x[a", 1), ("(?=a)", 1), ("(?", 1), ("[z-a]", 1),
            ("\U0001F600\U0001F600*+", 3),
        ]
        for pattern, position in cases:
            with self.subTest(pattern=pattern):
                with self.assertRaises(PatternError) as ctx:
                    analyze(pattern)
                self.assertEqual(ctx.exception.position, position)
                self.assertTrue(str(ctx.exception).endswith(f"position {position}"))

    def test_a_brace_that_is_not_a_quantifier_is_a_literal(self):
        self.assertEqual(summary("{"), [])
        self.assertEqual(summary("a{1"), [])
        self.assertEqual(summary(r"\(a+\)+"), [])
        self.assertEqual(summary("[(]a+[)]+"), [])

    def test_long_patterns_and_moderate_nesting_are_analyzed_quickly(self):
        start = time.monotonic()
        self.assertEqual(summary("ab*c?" * 800), [])
        self.assertEqual(summary("(" * 60 + "a" + ")" * 60), [])
        nested = [f for f in analyze("(a+)+" * 300) if f.kind == "nested-quantifier"]
        self.assertEqual(len(nested), 300)
        self.assertLess(time.monotonic() - start, 3)


class ValidateTests(unittest.TestCase):
    def test_match_and_no_match(self):
        self.assertEqual(validate("^[a-z]+$", "hello"), (True, None))
        self.assertEqual(validate("^[a-z]+$", "Hello"), (False, "no-match"))
        self.assertEqual(validate("ell", "hello"), (True, None))

    def test_input_longer_than_max_length_is_too_long(self):
        self.assertEqual(validate("^a+$", "aaaa", max_length=4), (True, None))
        self.assertEqual(validate("^a+$", "aaaaa", max_length=4), (False, "too-long"))
        self.assertTrue(validate("^.+$", "\U0001F600" * 3, max_length=3)[0])
        self.assertEqual(validate("^.+$", "\U0001F600" * 4, max_length=3), (False, "too-long"))

    def test_default_max_length_is_1000(self):
        self.assertTrue(validate("^a+$", "a" * 1000)[0])
        self.assertEqual(validate("^a+$", "a" * 1001), (False, "too-long"))

    def test_length_is_checked_before_the_pattern_and_before_matching(self):
        adversarial = "a" * 24 + "!"
        self.assertEqual(validate("^(a+)+$", adversarial, max_length=10), (False, "too-long"))
        self.assertEqual(validate("(", "x" * 50, max_length=10), (False, "too-long"))
        self.assertEqual(validate("^a+$", "a" * 2_000_000, max_length=100), (False, "too-long"))

    def test_an_unsafe_pattern_is_refused_without_running_it(self):
        start = time.monotonic()
        self.assertEqual(validate("^(a+)+$", "a" * 24 + "!"), (False, "unsafe-pattern"))
        self.assertEqual(validate("^(a|aa)+$", "a" * 24 + "!"), (False, "unsafe-pattern"))
        self.assertEqual(validate(".*.*x", "abc"), (False, "unsafe-pattern"))
        self.assertLess(time.monotonic() - start, 1)

    def test_an_invalid_pattern_raises_pattern_error(self):
        with self.assertRaises(PatternError) as ctx:
            validate("(a", "a")
        self.assertEqual(ctx.exception.position, 2)

    def test_max_length_must_be_a_positive_integer(self):
        for bad in [0, -1, 1.5, float("nan"), "10", True]:
            with self.subTest(max_length=bad):
                with self.assertRaises(ValueError):
                    validate("a", "a", max_length=bad)


DANGEROUS = {
    "nested-plus": (r"^(a+)+$", "ab"),
    "alternation": (r"^(a|aa)+$", "ab"),
    "words": (r"^(\w+\s?)*$", "a -"),
    "double-x": (r"^(x+x+)+y$", "xy"),
    "padded-words": (r"^(\s*\w+\s*)+$", "a -"),
    "comma-lists": (r"^(.*,)*$", "a,b"),
}

LONG = {
    "nested-plus": [("a" * 20000 + "!", False), ("a" * 20000, True)],
    "alternation": [("a" * 20000 + "!", False), ("a" * 20000, True)],
    "words": [("ab " * 5000 + "!", False), ("ab " * 5000 + "x", True)],
    "double-x": [("x" * 20000, False), ("x" * 20000 + "y", True)],
    "padded-words": [("a " * 10000 + "!", False), ("a " * 10000, True)],
    "comma-lists": [("a," * 10000 + "\na", False), ("a," * 10000, True)],
}

CHILD = """
import json, re, sys
data = json.load(sys.stdin)
regex = re.compile(data["pattern"], re.ASCII)
print(json.dumps([bool(regex.search(s)) for s in data["inputs"]]))
"""


class RewriteTests(unittest.TestCase):
    def test_one_pattern_per_dangerous_id(self):
        self.assertEqual(sorted(lesson.rewrites()), sorted(DANGEROUS))

    def test_rewrites(self):
        for ident, (pattern, alphabet) in DANGEROUS.items():
            with self.subTest(id=ident):
                safe = lesson.rewrites()[ident]
                self.assertTrue(analyze(pattern), "the checker must flag the dangerous pattern")
                self.assertNotEqual(safe, pattern)
                self.assertEqual(analyze(safe), [], f"the rewrite {safe} must pass your own checker")

    def test_rewrites_accept_and_reject_the_same_short_strings(self):
        for ident, (pattern, alphabet) in DANGEROUS.items():
            with self.subTest(id=ident):
                safe = re.compile(lesson.rewrites()[ident], re.ASCII)
                original = re.compile(pattern, re.ASCII)
                for length in range(10):
                    for chars in itertools.product(alphabet, repeat=length):
                        text = "".join(chars)
                        self.assertEqual(bool(safe.search(text)), bool(original.search(text)), repr(text))

    def test_rewrites_are_fast_on_long_adversarial_input(self):
        # A child process, so a backtracking rewrite is killed instead of hanging the tests.
        for ident, cases in LONG.items():
            with self.subTest(id=ident):
                safe = lesson.rewrites()[ident]
                payload = json.dumps({"pattern": safe, "inputs": [text for text, _ in cases]})
                try:
                    run = subprocess.run([sys.executable, "-c", CHILD], input=payload, text=True,
                                         capture_output=True, timeout=8)
                except subprocess.TimeoutExpired:
                    self.fail(f"the rewrite {safe} did not finish on a 20000 character input")
                self.assertEqual(run.returncode, 0, run.stderr)
                self.assertEqual(json.loads(run.stdout), [expected for _, expected in cases])


if __name__ == "__main__":
    unittest.main()
