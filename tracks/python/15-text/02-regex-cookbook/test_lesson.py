import json
import os
import subprocess
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

HERE = os.path.dirname(os.path.abspath(__file__))
MODULE = os.path.join(HERE, "solution.py" if os.environ.get("SOLUTIONS") == "1" else "exercise.py")

CHILD = """
import importlib.util, json, sys, time
spec = importlib.util.spec_from_file_location("lesson_child", sys.argv[1])
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
HEAD = '1.2.3.4 - - [10/Oct/2000:13:55:36 -0700] '
start = time.perf_counter()
value = eval(sys.argv[2], {"m": m, "HEAD": HEAD})
print(json.dumps({"value": value, "ms": (time.perf_counter() - start) * 1000}))
"""


def timed(expr, limit=5.0):
    """Evaluates `expr` (Python source, lesson module bound to `m`) in a child process.

    A regular expression stuck in backtracking cannot be interrupted, so the
    child is killed from outside when the time limit passes.
    """
    try:
        proc = subprocess.run(
            [sys.executable, "-c", CHILD, MODULE, expr],
            capture_output=True, text=True, timeout=limit,
            env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"},
        )
    except subprocess.TimeoutExpired:
        raise AssertionError(f"still running after {limit} s (catastrophic backtracking?): {expr[:80]}")
    if proc.returncode != 0:
        raise AssertionError(proc.stderr.strip().splitlines()[-1] if proc.stderr.strip() else "child failed")
    return json.loads(proc.stdout)


class Base(unittest.TestCase):
    def fast(self, expr, expected):
        result = timed(expr)
        self.assertEqual(result["value"], expected, expr[:80])
        self.assertLess(result["ms"], 1000, f"took {result['ms']:.0f} ms: {expr[:80]}")


COMMON = '127.0.0.1 - frank [10/Oct/2000:13:55:36 -0700] "GET /apache_pb.gif HTTP/1.0" 200 2326'
COMBINED = COMMON + ' "http://example.com/start.html" "Mozilla/4.08 [en] (Win98; I ;Nav)"'


class AccessLogTest(Base):
    def test_common_log_format(self):
        self.assertEqual(lesson.parse_access_log(COMMON), {
            "host": "127.0.0.1", "ident": None, "user": "frank",
            "time": "10/Oct/2000:13:55:36 -0700", "method": "GET", "path": "/apache_pb.gif",
            "protocol": "HTTP/1.0", "status": 200, "bytes": 2326, "referer": None, "user_agent": None,
        })

    def test_combined_log_format(self):
        entry = lesson.parse_access_log(COMBINED)
        self.assertEqual(entry["referer"], "http://example.com/start.html")
        self.assertEqual(entry["user_agent"], "Mozilla/4.08 [en] (Win98; I ;Nav)")
        self.assertEqual(entry["status"], 200)

    def test_dashes_mean_absent(self):
        entry = lesson.parse_access_log('10.0.0.1 - - [01/Jan/2024:00:00:00 +0000] "HEAD / HTTP/1.1" 304 - "-" "-"')
        for key in ("ident", "user", "bytes", "referer", "user_agent"):
            self.assertIsNone(entry[key], key)
        self.assertEqual(entry["status"], 304)
        self.assertEqual(entry["method"], "HEAD")

    def test_ipv6_query_http2_ident_and_user(self):
        entry = lesson.parse_access_log(
            '2001:db8::1 alice bob [31/Dec/1999:23:59:59 +0530] "POST /a%20b?x=1&y=[2] HTTP/2" 201 0')
        self.assertEqual(entry["host"], "2001:db8::1")
        self.assertEqual(entry["ident"], "alice")
        self.assertEqual(entry["user"], "bob")
        self.assertEqual(entry["time"], "31/Dec/1999:23:59:59 +0530")
        self.assertEqual(entry["method"], "POST")
        self.assertEqual(entry["path"], "/a%20b?x=1&y=[2]")
        self.assertEqual(entry["protocol"], "HTTP/2")
        self.assertEqual(entry["bytes"], 0)

    def test_escaped_quotes_stay_inside_and_backslashes_are_kept(self):
        entry = lesson.parse_access_log(COMMON + ' "-" "curl \\"quoted\\" \\\\ end"')
        self.assertEqual(entry["user_agent"], 'curl \\"quoted\\" \\\\ end')
        self.assertIsNone(entry["referer"])

    def test_rejects_malformed_lines(self):
        bad = [
            "", "garbage", COMMON + "\n", COMMON + " extra", COMMON + ' "only-referer"',
            COMMON + ' "ref" "agent" "third"', COMMON + ' "unterminated',
            COMMON.replace(" 200 ", " 20 "), COMMON.replace(" 200 ", " 2000 "), COMMON.replace(" 200 ", " OK "),
            COMMON.replace("GET", "get"), COMMON.replace(" HTTP/1.0", ""), COMMON.replace("HTTP/1.0", "FTP/1.0"),
            COMMON.replace("[10/Oct/2000:13:55:36 -0700]", "10/Oct/2000:13:55:36 -0700"),
            COMMON.replace("13:55:36", "13:55"), COMMON.replace("-0700", "0700"),
            COMMON.replace("127.0.0.1 - frank", "127.0.0.1 frank"), COMMON.replace(" 2326", ""),
            COMMON.replace('"GET /apache_pb.gif HTTP/1.0"', "GET /apache_pb.gif HTTP/1.0"),
            COMMON.replace("GET /apache_pb.gif", "GET  /apache_pb.gif"), " " + COMMON,
        ]
        for line in bad:
            with self.subTest(line=line):
                self.assertIsNone(lesson.parse_access_log(line))

    def test_adversarial_input_finishes_quickly(self):
        self.fast(r'''m.parse_access_log(HEAD + '"GET ' + '/'*100000)''', None)
        self.fast(r'''m.parse_access_log(HEAD + '"GET / HTTP/1.1" 200 5 "' + '\\'*100000)''', None)
        self.fast(r'''m.parse_access_log(HEAD + '"GET / HTTP/1.1" 200 5 "a" "' + 'a\\\\'*50000)''', None)
        self.fast(r"m.parse_access_log(' '*100000)", None)
        self.fast(r"m.parse_access_log('- '*50000 + '[')", None)
        self.fast(r"m.parse_access_log('a'*100000)", None)


def v(major, minor, patch, prerelease=(), build=()):
    return {"major": major, "minor": minor, "patch": patch, "prerelease": list(prerelease), "build": list(build)}


class SemverTest(Base):
    def test_valid_versions(self):
        cases = [
            ("0.0.0", v(0, 0, 0)),
            ("1.2.3", v(1, 2, 3)),
            ("10.20.30", v(10, 20, 30)),
            ("1.0.0-alpha", v(1, 0, 0, ["alpha"])),
            ("1.0.0-alpha.1", v(1, 0, 0, ["alpha", "1"])),
            ("1.0.0-0.3.7", v(1, 0, 0, ["0", "3", "7"])),
            ("1.0.0-x.7.z.92", v(1, 0, 0, ["x", "7", "z", "92"])),
            ("1.0.0-x-y-z.--", v(1, 0, 0, ["x-y-z", "--"])),
            ("1.0.0-0a", v(1, 0, 0, ["0a"])),
            ("1.0.0-a-0", v(1, 0, 0, ["a-0"])),
            ("1.0.0+20130313144700", v(1, 0, 0, [], ["20130313144700"])),
            ("1.0.0-beta+exp.sha.5114f85", v(1, 0, 0, ["beta"], ["exp", "sha", "5114f85"])),
            ("1.0.0+001", v(1, 0, 0, [], ["001"])),
            ("1.0.0-rc.1+build.1", v(1, 0, 0, ["rc", "1"], ["build", "1"])),
            ("1.2.3----RC-SNAPSHOT.12.9.1--.12+788", v(1, 2, 3, ["---RC-SNAPSHOT", "12", "9", "1--", "12"], ["788"])),
        ]
        for text, expected in cases:
            with self.subTest(text=text):
                self.assertEqual(lesson.parse_semver(text), expected)

    def test_invalid_versions(self):
        bad = [
            "", "1", "1.2", "1.2.3.4", "v1.2.3", "1.2.3 ", " 1.2.3", "1.2.3\n", "01.2.3", "1.02.3", "1.2.03",
            "-1.2.3", "1.2.-3", "1.2.3-", "1.2.3+", "1.2.3-+", "1.2.3-.", "1.2.3-a..b", "1.2.3-a.", "1.2.3-.a",
            "1.2.3-01", "1.2.3-a.01", "1.2.3-a_b", "1.2.3+a_b", "1.2.3+a..b", "1.2.3+.a", "1.2.3-alpha+",
            "1.2.3+build+more", "1.2.3-a+b-c+d", "1.2.x", "a.b.c", "1..3", "1.2.3-\u00e9", "1.2.\u0663",
            "\u0661.2.3",
        ]
        for text in bad:
            with self.subTest(text=text):
                self.assertIsNone(lesson.parse_semver(text))

    def test_build_may_have_leading_zeros_prerelease_numbers_may_not(self):
        self.assertIsNotNone(lesson.parse_semver("1.0.0+0001"))
        self.assertIsNone(lesson.parse_semver("1.0.0-0001"))
        self.assertIsNotNone(lesson.parse_semver("1.0.0-0"))

    def test_adversarial_input_finishes_quickly(self):
        self.fast(r"m.parse_semver('1.2.3-' + '0'*100000 + '!')", None)
        self.fast(r"m.parse_semver('1.2.3-' + 'a.'*50000 + '!')", None)
        self.fast(r"m.parse_semver('1.2.3+' + 'a-'*50000 + '.')", None)
        self.fast(r"m.parse_semver('1.'*50000)", None)
        self.fast(r"m.parse_semver('1.2.3-' + '1'*50000 + '.' + '-'*50000 + '_')", None)
        self.fast(r"m.parse_semver('9'*100000)", None)


class IsoTest(Base):
    def test_accepts_valid_syntax(self):
        good = [
            "2024-01-01", "0000-01-01", "9999-12-31", "2024-02-30", "2024-04-31",
            "2024-01-01T00:00", "2024-01-01T23:59", "2024-01-01T10:30:00", "2024-01-01T10:30:59", "2016-12-31T23:59:60",
            "2024-01-01T10:30:00Z", "2024-01-01T10:30Z", "2024-01-01T10:30:00.5", "2024-01-01T10:30:00.123456789Z",
            "2024-01-01T10:30:00+01:00", "2024-01-01T10:30:00-08:00", "2024-01-01T10:30+05:30",
            "2024-01-01T10:30:00+00:00", "2024-01-01T10:30:00-23:59",
        ]
        for text in good:
            with self.subTest(text=text):
                self.assertIs(lesson.is_iso_datetime(text), True)

    def test_rejects_invalid_syntax(self):
        bad = [
            "", "2024", "2024-01", "24-01-01", "2024-1-1", "2024-001", "20240101", "2024/01/01", "2024-00-10",
            "2024-13-01", "2024-01-00", "2024-01-32", "2024-01-01 ", " 2024-01-01", "2024-01-01\n", "2024-01-01T",
            "2024-01-01T10", "2024-01-01T10:3", "2024-01-01T24:00", "2024-01-01T10:60", "2024-01-01T10:30:61",
            "2024-01-01T10:30:", "2024-01-01T10:30:00.", "2024-01-01T10:30.5", "2024-01-01t10:30",
            "2024-01-01 10:30", "2024-01-01T10:30:00z", "2024-01-01T10:30:00+0100", "2024-01-01T10:30:00+01",
            "2024-01-01T10:30:00+24:00", "2024-01-01T10:30:00+01:60", "2024-01-01T10:30:00 +01:00", "2024-01-01Z",
            "2024-01-01+01:00", "2024-01-01T10:30:00ZZ", "2024-01-01T10:30:00,5", "\u06622024-01-01",
            "2024-01-01T10:30:00Z\n",
        ]
        for text in bad:
            with self.subTest(text=text):
                self.assertIs(lesson.is_iso_datetime(text), False)

    def test_adversarial_input_finishes_quickly(self):
        self.fast(r"m.is_iso_datetime('2024-01-01T10:00:00.' + '0'*100000 + 'x')", False)
        self.fast(r"m.is_iso_datetime('0'*100000)", False)
        self.fast(r"m.is_iso_datetime('2024-01-01T10:00:00' + '+01:00'*20000)", False)


class UuidTest(Base):
    def test_accepts_versions_1_to_8_either_case(self):
        good = [
            "123e4567-e89b-12d3-a456-426614174000",
            "550e8400-e29b-41d4-a716-446655440000",
            "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
            "6BA7B810-9DAD-11D1-80B4-00C04FD430C8",
            "6ba7B810-9DaD-11d1-80b4-00C04fd430c8",
            "01890a5d-ac96-774b-bcce-b302099a8057",
            "018f0a5d-ac96-8b4b-9cce-b302099a8057",
            "f47ac10b-58cc-3372-a567-0e02b2c3d479",
            "f47ac10b-58cc-5372-b567-0e02b2c3d479",
        ]
        for text in good:
            with self.subTest(text=text):
                self.assertIs(lesson.is_uuid(text), True)

    def test_rejects_everything_else(self):
        bad = [
            "", "not-a-uuid", "00000000-0000-0000-0000-000000000000", "ffffffff-ffff-ffff-ffff-ffffffffffff",
            "123e4567-e89b-02d3-a456-426614174000", "123e4567-e89b-92d3-a456-426614174000",
            "123e4567-e89b-12d3-c456-426614174000", "123e4567-e89b-12d3-0456-426614174000",
            "123e4567e89b12d3a456426614174000", "{123e4567-e89b-12d3-a456-426614174000}",
            "urn:uuid:123e4567-e89b-12d3-a456-426614174000",
            "123e4567-e89b-12d3-a456-42661417400", "123e4567-e89b-12d3-a456-4266141740000",
            "123e456-e89b-12d3-a456-426614174000", "123e4567-e89-12d3-a456-426614174000",
            "123e4567-e89b-12d3-a45-6426614174000", "123e4567-e89b-12d3-a456-42661417400g",
            "123e4567-e89b-12d3-a456-426614174000 ", " 123e4567-e89b-12d3-a456-426614174000",
            "123e4567-e89b-12d3-a456-426614174000\n", "123e4567_e89b_12d3_a456_426614174000",
            "123e4567-e89b-12d3-a456-42661417400\u0660",
        ]
        for text in bad:
            with self.subTest(text=text):
                self.assertIs(lesson.is_uuid(text), False)

    def test_adversarial_input_finishes_quickly(self):
        self.fast(r"m.is_uuid('a'*100000)", False)
        self.fast(r"m.is_uuid('0123456789abcdef-'*10000)", False)
        self.fast(r"m.is_uuid('123e4567-e89b-12d3-a456-426614174000'*5000)", False)


class SlugTest(Base):
    def test_accepts_lowercase_words_joined_by_single_hyphens(self):
        good = ["a", "0", "hello", "hello-world", "a-b-c", "2024-review", "v1-2-3", "123", "a" * 64, "ab-" * 21 + "a"]
        for text in good:
            with self.subTest(text=text):
                self.assertIs(lesson.is_slug(text), True)

    def test_rejects_everything_else(self):
        bad = [
            "", "-", "--", "-a", "a-", "a--b", "Hello", "helloWorld", "hello_world", "hello world", " hello",
            "hello ", "hello\n", "caf\u00e9", "a.b", "a/b", "a+b", "a" * 65, "ab-" * 22 + "a", "\u0663", "\u00e9-a",
        ]
        for text in bad:
            with self.subTest(text=text):
                self.assertIs(lesson.is_slug(text), False)

    def test_adversarial_input_finishes_quickly(self):
        self.fast(r"m.is_slug('a'*60 + '!')", False)
        self.fast(r"m.is_slug('a-'*30 + '!')", False)
        self.fast(r"m.is_slug('a'*100000 + '!')", False)
        self.fast(r"m.is_slug('a-'*50000 + '!')", False)
        self.fast(r"m.is_slug('-'*100000)", False)


class KeyValueTest(Base):
    def test_bare_and_quoted_values(self):
        self.assertEqual(lesson.extract_key_values('a=1 b=two c="three four"'),
                         [("a", "1"), ("b", "two"), ("c", "three four")])
        self.assertEqual(lesson.extract_key_values('level=info msg="user logged in" user_id=42'),
                         [("level", "info"), ("msg", "user logged in"), ("user_id", "42")])

    def test_empty_quoted_value_equals_inside_values_dotted_keys(self):
        self.assertEqual(lesson.extract_key_values('a="" b=x=y url=http://h/p?q=1&r=2'),
                         [("a", ""), ("b", "x=y"), ("url", "http://h/p?q=1&r=2")])
        self.assertEqual(lesson.extract_key_values("http.status=200 x-request-id=abc _k=1 K9=v"),
                         [("http.status", "200"), ("x-request-id", "abc"), ("_k", "1"), ("K9", "v")])

    def test_quoted_value_protects_its_contents(self):
        self.assertEqual(lesson.extract_key_values('msg="a=1 b=2" c=3'), [("msg", "a=1 b=2"), ("c", "3")])
        self.assertEqual(lesson.extract_key_values('msg="x, y = z"'), [("msg", "x, y = z")])

    def test_unescaping(self):
        self.assertEqual(lesson.extract_key_values(r'm="say \"hi\"" n="a\\b" o="c\nd"'),
                         [("m", 'say "hi"'), ("n", "a\\b"), ("o", "c\\nd")])
        self.assertEqual(lesson.extract_key_values(r'm="ends with backslash\\" z=1'),
                         [("m", "ends with backslash\\"), ("z", "1")])

    def test_any_whitespace_between_pairs(self):
        self.assertEqual(lesson.extract_key_values("  a=1\t\tb=2\nc=3  "), [("a", "1"), ("b", "2"), ("c", "3")])

    def test_duplicates_are_kept_in_order(self):
        self.assertEqual(lesson.extract_key_values("a=1 a=2 a=1"), [("a", "1"), ("a", "2"), ("a", "1")])

    def test_text_that_is_not_a_pair_is_skipped(self):
        extract = lesson.extract_key_values
        self.assertEqual(extract(""), [])
        self.assertEqual(extract("hello world"), [])
        self.assertEqual(extract("hello a=1 world b=2"), [("a", "1"), ("b", "2")])
        self.assertEqual(extract("=1 2a=3 -k=4 a b= =c"), [])
        self.assertEqual(extract("x=  y=1"), [("y", "1")])
        self.assertEqual(extract('a="unterminated b=2'), [("b", "2")])
        self.assertEqual(extract("xa=1 a=2"), [("xa", "1"), ("a", "2")])
        self.assertEqual(extract('a="x"b=2'), [("a", "x")])
        self.assertEqual(extract("key==1"), [("key", "=1")])

    def test_adversarial_input_finishes_quickly(self):
        self.fast(r"""m.extract_key_values('a="' + '\\'*100000)""", [])
        self.fast(r"""m.extract_key_values('a="' + '\\'*40 + 'x')""", [])
        self.fast(r"""m.extract_key_values('k="' + 'a'*100000)""", [])
        self.fast(r"m.extract_key_values('a'*100000)", [])
        self.fast(r"m.extract_key_values('a'*100000 + '=')", [])
        self.fast(r"len(m.extract_key_values('a=1 '*50000))", 50000)
        self.fast(r"""len(m.extract_key_values('a="b" '*30000))""", 30000)
        self.fast(r"m.extract_key_values('a '*100000 + 'b=1')", [["b", "1"]])


class SplitTest(Base):
    def test_plain_fields(self):
        split = lesson.split_outside_quotes
        self.assertEqual(split("a,b,c"), ["a", "b", "c"])
        self.assertEqual(split("single"), ["single"])
        self.assertEqual(split(" a , b "), [" a ", " b "])

    def test_empty_fields_are_kept(self):
        split = lesson.split_outside_quotes
        self.assertEqual(split(""), [""])
        self.assertEqual(split(","), ["", ""])
        self.assertEqual(split("a,"), ["a", ""])
        self.assertEqual(split(",a"), ["", "a"])
        self.assertEqual(split("a,,b"), ["a", "", "b"])
        self.assertEqual(split(",,,"), ["", "", "", ""])

    def test_commas_inside_double_quotes_do_not_split(self):
        split = lesson.split_outside_quotes
        self.assertEqual(split('a,"b,c",d'), ["a", '"b,c"', "d"])
        self.assertEqual(split('"a,b"'), ['"a,b"'])
        self.assertEqual(split('"a,b","c,d"'), ['"a,b"', '"c,d"'])
        self.assertEqual(split('"",""'), ['""', '""'])
        self.assertEqual(split('x"a,b"y,z'), ['x"a,b"y', "z"])
        self.assertEqual(split('"a,b",'), ['"a,b"', ""])
        self.assertEqual(split('"a\nb",c'), ['"a\nb"', "c"])

    def test_doubled_quote_stays_in_field(self):
        split = lesson.split_outside_quotes
        self.assertEqual(split('"say ""hi, there""",x'), ['"say ""hi, there"""', "x"])
        self.assertEqual(split('"a"",b",c'), ['"a"",b"', "c"])

    def test_single_quotes_are_ordinary(self):
        self.assertEqual(lesson.split_outside_quotes("it's,fine,'a,b'"), ["it's", "fine", "'a", "b'"])

    def test_unterminated_quote_swallows_the_rest(self):
        split = lesson.split_outside_quotes
        self.assertEqual(split('a,"b,c'), ["a", '"b,c'])
        self.assertEqual(split('"'), ['"'])
        self.assertEqual(split('a,",,'), ["a", '",,'])

    def test_adversarial_input_finishes_quickly(self):
        self.fast(r"""len(m.split_outside_quotes('"' + 'a'*100000))""", 1)
        self.fast(r"len(m.split_outside_quotes('a,'*50000))", 50001)
        self.fast(r"""len(m.split_outside_quotes('"a,'*30000))""", 15001)
        self.fast(r"""len(m.split_outside_quotes('"",'*30000))""", 30001)
        self.fast(r"""len(m.split_outside_quotes('a'*100000 + ',' + '"'*99999))""", 2)
        self.fast(r"len(m.split_outside_quotes(','*100000))", 100001)


if __name__ == "__main__":
    unittest.main()
