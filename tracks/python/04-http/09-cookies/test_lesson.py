import os
import sys
import unittest
from datetime import datetime, timedelta, timezone

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)
set_cookie = lesson.serialize_set_cookie
parse = lesson.parse_cookie_header


def utc(*args):
    return datetime(*args, tzinfo=timezone.utc)


class SerializeTests(unittest.TestCase):
    def bad(self, name, value, **kw):
        with self.assertRaises(ValueError, msg=repr((name, value, kw))):
            set_cookie(name, value, **kw)

    def test_bare_empty_and_quoted_values(self):
        self.assertEqual(set_cookie("sid", "abc"), "sid=abc")
        self.assertEqual(set_cookie("sid", ""), "sid=")
        self.assertEqual(set_cookie("sid", '"abc"'), 'sid="abc"')
        self.assertEqual(set_cookie("sid", "a=b=="), "sid=a=b==")

    def test_every_token_character_in_a_name(self):
        name = "!#$%&'*+-.^_`|~aZ09"
        self.assertEqual(set_cookie(name, "v"), name + "=v")

    def test_invalid_names(self):
        for name in ["", "a b", "a;b", "a=b", "a,b", 'a"b', "a(b)", "a/b", "a\r\nb", "a\tb", "é", "a\x7f", "a\n", 5, None]:
            self.bad(name, "v")

    def test_values_that_break_out_of_the_header(self):
        values = ["a b", "a;b", "a,b", 'a"b', "a\\b", "a\r\nSet-Cookie: x=1", "a\nb", "a\tb", "\x7f", "é", '"abc', 'abc"', '"a b"', '"a"b"', "a\n", 5, None]
        for v in values:
            self.bad("a", v)

    def test_attribute_order_with_every_attribute(self):
        got = set_cookie(
            "id", "a3fWa",
            expires=utc(1994, 11, 6, 8, 49, 37), max_age=3600, domain="example.com", path="/docs",
            secure=True, http_only=True, same_site="lax", partitioned=True,
        )
        self.assertEqual(
            got,
            "id=a3fWa; Expires=Sun, 06 Nov 1994 08:49:37 GMT; Max-Age=3600; Domain=example.com; "
            "Path=/docs; Secure; HttpOnly; SameSite=Lax; Partitioned",
        )

    def test_flags_only_when_true(self):
        self.assertEqual(set_cookie("a", "b", secure=False, http_only=False, partitioned=False, path=None, max_age=None), "a=b")
        self.assertEqual(set_cookie("a", "b", http_only=True), "a=b; HttpOnly")

    def test_expires_is_imf_fixdate(self):
        self.assertEqual(set_cookie("a", "b", expires=utc(2024, 1, 5, 3, 4, 5)), "a=b; Expires=Fri, 05 Jan 2024 03:04:05 GMT")
        self.assertEqual(set_cookie("a", "b", expires=utc(2038, 12, 31, 23, 59, 59)), "a=b; Expires=Fri, 31 Dec 2038 23:59:59 GMT")
        self.assertEqual(set_cookie("a", "b", expires=utc(1970, 1, 1)), "a=b; Expires=Thu, 01 Jan 1970 00:00:00 GMT")

    def test_expires_converts_other_zones_to_gmt(self):
        plus2 = timezone(timedelta(hours=2))
        got = set_cookie("a", "b", expires=datetime(2024, 1, 5, 1, 4, 5, tzinfo=plus2))
        self.assertEqual(got, "a=b; Expires=Thu, 04 Jan 2024 23:04:05 GMT")

    def test_invalid_expires(self):
        self.bad("a", "b", expires=datetime(2030, 1, 1))
        self.bad("a", "b", expires="2030-01-01")
        self.bad("a", "b", expires=1700000000)
        self.bad("a", "b", expires=utc(1600, 1, 1))

    def test_max_age_integers(self):
        self.assertEqual(set_cookie("a", "b", max_age=0), "a=b; Max-Age=0")
        self.assertEqual(set_cookie("a", "b", max_age=-1), "a=b; Max-Age=-1")
        self.assertEqual(set_cookie("a", "b", max_age=31536000), "a=b; Max-Age=31536000")
        for v in [1.5, float("nan"), "10", True]:
            self.bad("a", "b", max_age=v)

    def test_domain(self):
        self.assertEqual(set_cookie("a", "b", domain="example.com"), "a=b; Domain=example.com")
        self.assertEqual(set_cookie("a", "b", domain=".example.com"), "a=b; Domain=example.com")
        self.assertEqual(set_cookie("a", "b", domain="localhost"), "a=b; Domain=localhost")
        self.assertEqual(set_cookie("a", "b", domain="a-b.x1.org"), "a=b; Domain=a-b.x1.org")
        for d in ["", ".", "..example.com", "exa mple.com", "a;b.com", "example.com/x", "ex_ample.com", "-a.com", "a-.com", "a..com", "example.com.", "é.com", "a.com\r\nX: 1", "a.com\n", 5]:
            self.bad("a", "b", domain=d)
        self.bad("a", "b", domain="a" * 1025)

    def test_path(self):
        self.assertEqual(set_cookie("a", "b", path="/"), "a=b; Path=/")
        self.assertEqual(set_cookie("a", "b", path="/a b/c"), "a=b; Path=/a b/c")
        for p in ["", "a", "/a;b", "/a\nb", "/a\r\nb", "/a\x7f", "/é", "/a\n", 5]:
            self.bad("a", "b", path=p)
        self.assertEqual(len(set_cookie("a", "b", path="/" + "p" * 1023)), len("a=b; Path=") + 1024)
        self.bad("a", "b", path="/" + "p" * 1024)

    def test_same_site(self):
        self.assertEqual(set_cookie("a", "b", same_site="strict"), "a=b; SameSite=Strict")
        self.assertEqual(set_cookie("a", "b", same_site="LAX"), "a=b; SameSite=Lax")
        self.assertEqual(set_cookie("a", "b", same_site="None", secure=True), "a=b; Secure; SameSite=None")
        for v in ["", "loose", "Lax; Secure", True]:
            self.bad("a", "b", same_site=v)

    def test_same_site_none_requires_secure(self):
        self.bad("a", "b", same_site="None")
        self.bad("a", "b", same_site="none", secure=False)

    def test_partitioned_requires_secure(self):
        self.assertEqual(set_cookie("a", "b", partitioned=True, secure=True), "a=b; Secure; Partitioned")
        self.bad("a", "b", partitioned=True)

    def test_secure_prefix(self):
        self.assertEqual(set_cookie("__Secure-a", "b", secure=True), "__Secure-a=b; Secure")
        self.bad("__Secure-a", "b")
        self.bad("__secure-a", "b", http_only=True)
        self.bad("__SECURE-a", "b", secure=False)
        self.assertEqual(set_cookie("x__Secure-a", "b"), "x__Secure-a=b")

    def test_host_prefix(self):
        self.assertEqual(set_cookie("__Host-a", "b", secure=True, path="/"), "__Host-a=b; Path=/; Secure")
        self.assertEqual(set_cookie("__host-a", "b", secure=True, path="/"), "__host-a=b; Path=/; Secure")
        self.bad("__Host-a", "b", path="/")
        self.bad("__Host-a", "b", secure=True)
        self.bad("__Host-a", "b", secure=True, path="/app")
        self.bad("__Host-a", "b", secure=True, path="/", domain="example.com")
        self.bad("__HOST-a", "b")

    def test_size_limit(self):
        self.assertEqual(len(set_cookie("a" * 10, "b" * 4086)), 4097)
        self.bad("a" * 10, "b" * 4087)
        self.bad("a" * 4097, "")
        self.assertEqual(len(set_cookie("a", '"' + "b" * 4093 + '"')), 4097)
        self.bad("a", '"' + "b" * 4094 + '"')


class ParseTests(unittest.TestCase):
    def test_order_and_duplicates(self):
        self.assertEqual(parse("a=1; b=2"), [("a", "1"), ("b", "2")])
        self.assertEqual(parse("a=1; a=2; b=3; a=4"), [("a", "1"), ("a", "2"), ("b", "3"), ("a", "4")])

    def test_trims_spaces_and_tabs(self):
        self.assertEqual(parse("  a=1 ;\tb = 2\t;c=3"), [("a", "1"), ("b", "2"), ("c", "3")])

    def test_quotes(self):
        self.assertEqual(parse('a="xyz"; b=""; c="a b"; d=""x""'), [("a", "xyz"), ("b", "")])
        self.assertEqual(parse('a="abc; b=2'), [("b", "2")])

    def test_splits_at_first_equals(self):
        self.assertEqual(parse("t=YWJj==; u=a=b=c"), [("t", "YWJj=="), ("u", "a=b=c")])
        self.assertEqual(parse("a="), [("a", "")])

    def test_skips_malformed_pieces(self):
        self.assertEqual(parse("novalue; a=1; =x; b c=1; d=e f; g=h,i; ;; j=2;"), [("a", "1"), ("j", "2")])

    def test_skips_control_and_non_ascii(self):
        self.assertEqual(parse("a=1\r\nb=2; c=é; d=\x7f; e=5"), [("e", "5")])
        self.assertEqual(parse("a=1\n"), [])

    def test_missing_or_empty_header(self):
        for h in [None, "", 5, ["a=1"], b"a=1"]:
            self.assertEqual(parse(h), [])
        self.assertEqual(parse(" ; "), [])

    def test_no_percent_decoding(self):
        self.assertEqual(parse("a=hello%20world"), [("a", "hello%20world")])

    def test_size_limit(self):
        ok = "a" * 10 + "=" + "b" * 4086
        too_big = "a" * 10 + "=" + "b" * 4087
        self.assertEqual([n for n, _ in parse(f"{too_big}; z=1; {ok}")], ["z", "a" * 10])

    def test_round_trip(self):
        header = set_cookie("sid", '"q1w2=="', path="/")
        self.assertEqual(parse(header.split("; ")[0]), [("sid", "q1w2==")])


if __name__ == "__main__":
    unittest.main()
