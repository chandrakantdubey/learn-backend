import os
import re
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

PAYLOADS = [
    "<script>alert(1)</script>",
    '"><script>alert(1)</script>',
    "'><img src=x onerror=alert(1)>",
    "<svg/onload=alert(1)>",
    '" onmouseover="alert(1)',
    "' onfocus='alert(1)' autofocus='",
    "</script><script>alert(1)</script>",
    "<!--<script>",
    "</textarea><script>alert(1)</script>",
    '\\"; alert(1); //',
    "${alert(1)}",
    "`-alert(1)-`",
    "<img src=x onerror=alert(1)//",
    "a\u2028b\u2029c\nd\re",
]

NONCE = "AAECAwQFBgcICQoLDA0ODw=="


class EscapeHtmlTest(unittest.TestCase):
    def test_five_characters(self):
        self.assertEqual(
            lesson.escape_html("<a href=\"x\" title='y'>&</a>"),
            "&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;",
        )
        self.assertEqual(lesson.escape_html("plain text 123"), "plain text 123")
        self.assertEqual(lesson.escape_html("&lt;"), "&amp;lt;")
        self.assertEqual(lesson.escape_html("héllo ✓"), "héllo ✓")

    def test_non_strings(self):
        self.assertEqual(lesson.escape_html(42), "42")
        self.assertEqual(lesson.escape_html(None), "")

    def test_payloads_leave_no_markup(self):
        for p in PAYLOADS:
            rest = re.sub(r"&(amp|lt|gt|quot|#39);", "", lesson.escape_html(p))
            self.assertIsNone(re.search(r"[&<>\"']", rest), p)


class EscapeAttrTest(unittest.TestCase):
    def test_encoding(self):
        self.assertEqual(lesson.escape_attr("abcXYZ019,._-"), "abcXYZ019,._-")
        self.assertEqual(lesson.escape_attr("a b"), "a&#x20;b")
        self.assertEqual(lesson.escape_attr('" onmouseover="x'), "&#x22;&#x20;onmouseover&#x3D;&#x22;x")
        self.assertEqual(lesson.escape_attr("'`=<>&/:"), "&#x27;&#x60;&#x3D;&#x3C;&#x3E;&#x26;&#x2F;&#x3A;")
        self.assertEqual(lesson.escape_attr("a\tb\nc"), "a&#x9;b&#xA;c")
        self.assertEqual(lesson.escape_attr("héllo ✓"), "héllo&#x20;✓")
        self.assertEqual(lesson.escape_attr(None), "")

    def test_payloads_safe_unquoted(self):
        for p in PAYLOADS:
            rest = re.sub(r"&#x[0-9A-F]+;", "", lesson.escape_attr(p))
            self.assertRegex(rest, r"^[A-Za-z0-9,._\-\u0080-\U0010ffff]*$", p)


class EscapeJsTest(unittest.TestCase):
    def test_quotes_backslash_brackets(self):
        self.assertEqual(lesson.escape_js_string("a'b\"c`d"), "a\\u0027b\\u0022c\\u0060d")
        self.assertEqual(lesson.escape_js_string("a\\b"), "a\\\\b")
        self.assertEqual(lesson.escape_js_string("<&>"), "\\u003C\\u0026\\u003E")
        self.assertEqual(lesson.escape_js_string("${x}"), "\\u0024{x}")
        self.assertEqual(lesson.escape_js_string("plain / text"), "plain / text")

    def test_script_breakout(self):
        self.assertEqual(
            lesson.escape_js_string("</script><script>alert(1)</script>"),
            "\\u003C/script\\u003E\\u003Cscript\\u003Ealert(1)\\u003C/script\\u003E",
        )
        self.assertEqual(lesson.escape_js_string("<!--"), "\\u003C!--")
        self.assertNotIn("</script", lesson.escape_js_string("</SCRIPT >").lower())

    def test_controls_and_line_separators(self):
        self.assertEqual(lesson.escape_js_string("a\nb\rc\td"), "a\\u000Ab\\u000Dc\\u0009d")
        self.assertEqual(lesson.escape_js_string("\u2028\u2029"), "\\u2028\\u2029")
        self.assertEqual(lesson.escape_js_string("\x00\x7f"), "\\u0000\\u007F")

    def test_payloads(self):
        for p in PAYLOADS:
            out = lesson.escape_js_string(p)
            self.assertIsNone(re.search("[<>&$'\"`\n\r\u2028\u2029]", out), p)
            # undo the escaping the way a JavaScript parser would
            decoded = re.sub(r"\\(u[0-9A-F]{4}|\\)", lambda m: "\\" if m.group(1) == "\\" else chr(int(m.group(1)[1:], 16)), out)
            self.assertEqual(decoded, p)


class SafeUrlTest(unittest.TestCase):
    def test_allowed(self):
        for u in [
            "https://example.com/a?b=1&c=2#x",
            "http://example.com",
            "HTTPS://EXAMPLE.COM",
            "mailto:user@example.com",
            "MailTo:user@example.com?subject=Hi",
            "/path/to/page",
            "../up",
            "./here",
            "?q=1",
            "#section",
            "page.html",
            "a/b:c",
            "//cdn.example.com/x.js",
        ]:
            self.assertEqual(lesson.safe_url(u), u, u)

    def test_cleaning(self):
        self.assertEqual(lesson.safe_url("  https://example.com  "), "https://example.com")
        self.assertEqual(lesson.safe_url("\x01 https://example.com"), "https://example.com")
        self.assertEqual(lesson.safe_url("ht\ttps://exa\nmple.com"), "https://example.com")
        self.assertEqual(lesson.safe_url("https://example.com/a\r\nb"), "https://example.com/ab")

    def test_javascript_obfuscations(self):
        for u in [
            "javascript:alert(1)",
            "JAVASCRIPT:alert(1)",
            "JaVaScRiPt:alert(1)",
            "  javascript:alert(1)",
            "\tjavascript:alert(1)",
            "\x01javascript:alert(1)",
            "java\tscript:alert(1)",
            "java\nscript:alert(1)",
            "java\r\nscript:alert(1)",
            "javascript\t:alert(1)",
            "jav&#x09;ascript:alert(1)",
            "jav&#9;ascript:alert(1)",
            "&#106;avascript:alert(1)",
            "&#x6A;avascript:alert(1)",
            "&#0000106avascript:alert(1)",
            "javascript&colon;alert(1)",
            "javascript&#58;alert(1)",
            "java&Tab;script:alert(1)",
            "java&NewLine;script:alert(1)",
            "javascript:/*https://example.com*/alert(1)",
            "javascript://%0aalert(1)",
            "\u00a0javascript:alert(1)",
            "java\x00script:alert(1)",
        ]:
            self.assertIsNone(lesson.safe_url(u), repr(u))

    def test_other_rejections(self):
        for u in [
            "data:text/html,<script>alert(1)</script>",
            "vbscript:msgbox(1)",
            "file:///etc/passwd",
            "ftp://example.com",
            "blob:https://example.com/x",
            "about:blank",
            "tel:+123",
            "x:y",
            "",
            "   ",
            "\t\n",
            "https://exa\x01mple.com",
            None,
        ]:
            self.assertIsNone(lesson.safe_url(u), repr(u))


class RenderTemplateTest(unittest.TestCase):
    def test_contexts(self):
        data = {"name": "<b>\"O'Neil\"</b>", "url": "https://example.com/?a=1&b=2", "n": 7}
        r = lesson.render_template
        self.assertEqual(r("<p>{{name}}</p>", data), "<p>&lt;b&gt;&quot;O&#39;Neil&quot;&lt;/b&gt;</p>")
        self.assertEqual(r("<p>{{ html : name }}</p>", data), "<p>&lt;b&gt;&quot;O&#39;Neil&quot;&lt;/b&gt;</p>")
        self.assertEqual(
            r('<input value="{{attr:name}}">', data),
            '<input value="&#x3C;b&#x3E;&#x22;O&#x27;Neil&#x22;&#x3C;&#x2F;b&#x3E;">',
        )
        self.assertEqual(
            r('<script>var n = "{{js:name}}";</script>', data),
            '<script>var n = "\\u003Cb\\u003E\\u0022O\\u0027Neil\\u0022\\u003C/b\\u003E";</script>',
        )
        self.assertEqual(
            r('<a href="{{url:url}}">x</a>', data),
            '<a href="https&#x3A;&#x2F;&#x2F;example.com&#x2F;&#x3F;a&#x3D;1&#x26;b&#x3D;2">x</a>',
        )
        self.assertEqual(r("{{n}}", data), "7")

    def test_unsafe_urls_and_paths(self):
        r = lesson.render_template
        self.assertEqual(r('<a href="{{url:u}}">', {"u": "javascript:alert(1)"}), '<a href="&#x23;">')
        self.assertEqual(r('<a href="{{url:u}}">', {"u": "java\tscript:alert(1)"}), '<a href="&#x23;">')
        self.assertEqual(r('<a href="{{url:missing}}">', {}), '<a href="&#x23;">')
        self.assertEqual(r("{{user.profile.name}}", {"user": {"profile": {"name": "A&B"}}}), "A&amp;B")

    def test_missing_and_inherited(self):
        r = lesson.render_template
        self.assertEqual(r("[{{a}}][{{a.b}}][{{x.y.z}}]", {"a": None, "x": {"y": 1}}), "[][][]")
        self.assertEqual(r("[{{__class__}}][{{keys}}][{{__doc__}}]", {}), "[][][]")
        self.assertEqual(r("[{{a.upper}}]", {"a": "abc"}), "[]")

    def test_no_reexpansion_and_literals(self):
        r = lesson.render_template
        self.assertEqual(r('<i>{{a}}</i> & "{ok}"', {"a": "{{b}}", "b": "X"}), '<i>{{b}}</i> & "{ok}"')
        self.assertEqual(r("no tags", {}), "no tags")
        self.assertEqual(r("{{a}}{{a}}", {"a": "<"}), "&lt;&lt;")

    def test_payloads_in_every_context(self):
        r = lesson.render_template
        for p in PAYLOADS:
            data = {"p": p}
            html = r("<div>{{p}}</div>", data)[5:-6]
            self.assertIsNone(re.search("[<>\"']", html), p)
            attr = r("<div title={{attr:p}}>", data)[len("<div title=") : -1]
            self.assertRegex(attr, r"^[A-Za-z0-9,._\-&#;\u0080-\U0010ffff]*$", p)
            script = r('<script>x = "{{js:p}}"</script>', data)
            self.assertEqual(len(re.findall(r"(?i)</?script", script)), 2, p)
            self.assertNotIn("javascript", r("<a href={{url:p}}>", data).lower(), p)

    def test_malformed(self):
        r = lesson.render_template
        with self.assertRaises(ValueError):
            r("{{a", {"a": 1})
        for bad in ["{{raw:a}}", "{{ }}", "{{a b}}", "{{a..b}}", "{{js:a:b}}", "{{__class__:a}}"]:
            with self.assertRaises(ValueError, msg=bad):
                r(bad, {})


class NonceTest(unittest.TestCase):
    def test_base64_of_16_bytes(self):
        seen = []

        def fixed(n):
            seen.append(n)
            return bytes(range(n))

        self.assertEqual(lesson.generate_nonce(fixed), NONCE)
        self.assertEqual(seen, [16])

    def test_wrong_length_and_default(self):
        with self.assertRaises(ValueError):
            lesson.generate_nonce(lambda n: b"\x00" * 8)
        with self.assertRaises(ValueError):
            lesson.generate_nonce(lambda n: b"")
        a, b = lesson.generate_nonce(), lesson.generate_nonce()
        self.assertRegex(a, r"^[A-Za-z0-9+/]{22}==$")
        self.assertNotEqual(a, b)


class BuildCspTest(unittest.TestCase):
    BASE = (
        "default-src 'self'; script-src 'nonce-AAECAwQFBgcICQoLDA0ODw==' 'strict-dynamic'; "
        "object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
    )

    def test_strict_policy(self):
        self.assertEqual(lesson.build_csp(NONCE), self.BASE)

    def test_optional_directives(self):
        self.assertEqual(
            lesson.build_csp(
                NONCE,
                img_src=["https://img.example.com", "data:"],
                connect_src=["https://api.example.com"],
                report_uri="/csp-report",
            ),
            self.BASE
            + "; img-src 'self' https://img.example.com data:; connect-src 'self' https://api.example.com; report-uri /csp-report",
        )
        self.assertEqual(lesson.build_csp(NONCE, img_src=[], connect_src=[]), self.BASE)

    def test_bad_nonce(self):
        for bad in ["", "abc", None, "AAECAwQFBgcICQoLDA0ODw'; script-src *", NONCE + "\n"]:
            with self.assertRaises(ValueError, msg=repr(bad)):
                lesson.build_csp(bad)

    def test_bad_sources(self):
        for bad in ["https://a.com; script-src *", "a,b", "a b", "a\r\nSet-Cookie: x=1", ""]:
            for kwargs in ({"img_src": [bad]}, {"connect_src": [bad]}, {"report_uri": bad}):
                with self.assertRaises(ValueError, msg=repr((bad, kwargs))):
                    lesson.build_csp(NONCE, **kwargs)

    def test_nonce_in_template_and_header(self):
        nonce = lesson.generate_nonce()
        page = lesson.render_template('<script nonce="{{attr:nonce}}">run()</script>', {"nonce": nonce})
        value = re.search(r'nonce="([^"]*)"', page).group(1)
        value = re.sub(r"&#x([0-9A-F]+);", lambda m: chr(int(m.group(1), 16)), value)
        self.assertEqual(value, nonce)
        self.assertIn(f"'nonce-{nonce}'", lesson.build_csp(nonce))


if __name__ == "__main__":
    unittest.main()
