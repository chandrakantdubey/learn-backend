import hashlib
import hmac
import io
import json
import os
import sys
import unittest
from wsgiref.util import setup_testing_defaults

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

ALLOWED = ["https://app.example.com", "http://localhost:3000"]
SECRET = "test-secret"


def hmac_hex(session_id, key=SECRET):
    return hmac.new(key.encode(), session_id.encode(), hashlib.sha256).hexdigest()


class TokenTest(unittest.TestCase):
    def test_token_is_hex_hmac_sha256_of_session_id(self):
        self.assertEqual(lesson.csrf_token("sess-1", SECRET), hmac_hex("sess-1"))
        self.assertEqual(
            lesson.csrf_token("sess-1", "s3cret"),
            "042198485d24700c47d09a4aa8ab5303aec8814ef6d855c399b3f0e68a8ab890",
        )
        self.assertNotEqual(lesson.csrf_token("sess-2", SECRET), lesson.csrf_token("sess-1", SECRET))

    def test_verify_accepts_only_the_token_of_that_session_and_secret(self):
        good = lesson.csrf_token("sess-1", SECRET)
        self.assertIs(lesson.verify_csrf_token("sess-1", good, SECRET), True)
        self.assertIs(lesson.verify_csrf_token("sess-2", good, SECRET), False)
        self.assertIs(lesson.verify_csrf_token("sess-1", good, "other"), False)
        self.assertIs(lesson.verify_csrf_token("sess-1", good.upper(), SECRET), False)
        self.assertIs(lesson.verify_csrf_token("sess-1", good[:-1], SECRET), False)
        self.assertIs(lesson.verify_csrf_token("sess-1", good + "0", SECRET), False)

    def test_verify_never_raises_on_bad_input(self):
        for bad in (None, "", 42, {}, ["x"], b"abc", "é" * 32):
            self.assertIs(lesson.verify_csrf_token("sess-1", bad, SECRET), False, repr(bad))


def check(method, headers):
    return lesson.check_provenance(method, headers, ALLOWED)


class ProvenanceTest(unittest.TestCase):
    def test_safe_methods_pass_in_any_case(self):
        for method in ("GET", "HEAD", "OPTIONS", "get"):
            self.assertEqual(check(method, {}), (True, "safe_method"))
        self.assertEqual(check("GET", {"sec-fetch-site": "cross-site"}), (True, "safe_method"))

    def test_sec_fetch_site_decides_when_present(self):
        self.assertEqual(check("POST", {"sec-fetch-site": "same-origin"}), (True, "fetch_metadata"))
        self.assertEqual(check("delete", {"sec-fetch-site": "none"}), (True, "fetch_metadata"))
        self.assertEqual(check("POST", {"sec-fetch-site": "cross-site"}), (False, "cross_site"))
        self.assertEqual(check("POST", {"sec-fetch-site": "same-site"}), (False, "cross_site"))
        self.assertEqual(check("POST", {"sec-fetch-site": ""}), (False, "cross_site"))
        self.assertEqual(
            check("POST", {"sec-fetch-site": "cross-site", "origin": "https://app.example.com", "referer": "https://app.example.com/"}),
            (False, "cross_site"),
        )

    def test_origin_is_compared_to_the_allowlist(self):
        self.assertEqual(check("POST", {"origin": "https://app.example.com"}), (True, "origin"))
        self.assertEqual(check("PUT", {"origin": "http://localhost:3000"}), (True, "origin"))
        for origin in (
            "https://evil.example", "null", "", "https://app.example.com.evil.example",
            "http://app.example.com", "https://APP.example.com", "https://app.example.com/",
        ):
            self.assertEqual(check("POST", {"origin": origin}), (False, "origin_not_allowed"), origin)
        self.assertEqual(
            check("POST", {"origin": "null", "referer": "https://app.example.com/form"}),
            (False, "origin_not_allowed"),
        )

    def test_referer_is_parsed_to_an_origin(self):
        for referer in (
            "https://app.example.com/settings?tab=1#x",
            "HTTPS://App.Example.com:443/x",
            "http://localhost:3000/",
        ):
            self.assertEqual(check("POST", {"referer": referer}), (True, "referer"), referer)
        for referer in (
            "https://evil.example/",
            "https://app.example.com.evil.example/",
            "https://app.example.com@evil.example/",
            "https://evil.example/https://app.example.com/",
            "https://app.example.com:8443/",
            "http://localhost:3001/",
            "not a url",
            "",
            "ftp://app.example.com/",
            "javascript:alert(1)",
        ):
            self.assertEqual(check("POST", {"referer": referer}), (False, "referer_not_allowed"), referer)

    def test_no_provenance_is_rejected(self):
        self.assertEqual(check("POST", {}), (False, "no_provenance"))
        self.assertEqual(check("PATCH", {"cookie": "sid=abc"}), (False, "no_provenance"))


SESSIONS = {"abc": "sess-abc", "def": "sess-def"}


def get_session_id(environ):
    for part in environ.get("HTTP_COOKIE", "").split(";"):
        name, _, value = part.strip().partition("=")
        if name == "sid":
            return SESSIONS.get(value)
    return None


class Harness:
    """Calls a WSGI app in process and records what reached the inner app."""

    def __init__(self, **options):
        self.calls = []
        self.bodies = []

        def inner(environ, start_response):
            self.calls.append(environ["REQUEST_METHOD"])
            self.bodies.append(environ["wsgi.input"].read())
            start_response("200 OK", [("Content-Type", "text/plain")])
            return [b"ok"]

        self.app = lesson.csrf_protect(inner, ALLOWED, **options)

    def send(self, method="POST", headers=None, body=b"", content_length=None):
        environ = {"REQUEST_METHOD": method, "PATH_INFO": "/transfer", "wsgi.input": io.BytesIO(body)}
        setup_testing_defaults(environ)
        environ["wsgi.input"] = io.BytesIO(body)
        if content_length is None:
            content_length = len(body)
        if content_length is not False:
            environ["CONTENT_LENGTH"] = str(content_length)
        for name, value in (headers or {}).items():
            if name == "content-type":
                environ["CONTENT_TYPE"] = value
            else:
                environ["HTTP_" + name.upper().replace("-", "_")] = value
        captured = {}

        def start_response(status, response_headers, exc_info=None):
            captured["status"] = status
            captured["headers"] = dict(response_headers)

        chunks = self.app(environ, start_response)
        captured["body"] = b"".join(chunks)
        return captured

    def reason(self, **kwargs):
        response = self.send(**kwargs)
        assert response["status"].startswith("403"), response
        return json.loads(response["body"])["reason"]


SAME_ORIGIN = {"sec-fetch-site": "same-origin", "cookie": "sid=abc"}
GOOD = lesson.csrf_token("sess-abc", SECRET) if hasattr(lesson, "csrf_token") else ""
FORM = {"content-type": "application/x-www-form-urlencoded"}


def protected():
    return Harness(secret=SECRET, get_session_id=get_session_id)


class MiddlewareProvenanceOnlyTest(unittest.TestCase):
    def test_cross_site_is_rejected_with_json_403_and_the_app_is_not_called(self):
        h = Harness()
        bad = h.send(headers={"sec-fetch-site": "cross-site", "cookie": "sid=abc"})
        self.assertTrue(bad["status"].startswith("403"))
        self.assertEqual(bad["headers"]["Content-Type"], "application/json")
        self.assertEqual(json.loads(bad["body"]), {"error": "csrf", "reason": "cross_site"})
        self.assertEqual(bad["body"], b'{"error":"csrf","reason":"cross_site"}')
        self.assertTrue(h.send(headers={"origin": "null"})["status"].startswith("403"))
        self.assertEqual(h.reason(), "no_provenance")
        self.assertEqual(h.calls, [])

        self.assertEqual(h.send(headers=SAME_ORIGIN)["status"], "200 OK")
        self.assertEqual(h.send(headers={"origin": "https://app.example.com"})["status"], "200 OK")
        self.assertEqual(h.send(headers={"referer": "https://app.example.com/page"})["status"], "200 OK")
        self.assertEqual(h.calls, ["POST", "POST", "POST"])


class MiddlewareTokenTest(unittest.TestCase):
    def test_safe_methods_reach_the_app_without_a_token(self):
        h = protected()
        self.assertEqual(h.send(method="GET", headers={"cookie": "sid=abc"})["status"], "200 OK")

    def test_a_token_is_required_even_for_same_origin_requests(self):
        h = protected()
        self.assertEqual(h.reason(headers=SAME_ORIGIN), "token_missing")
        for token in ("nope", "", lesson.csrf_token("sess-def", SECRET), lesson.csrf_token("sess-abc", "other")):
            self.assertEqual(h.reason(headers={**SAME_ORIGIN, "x-csrf-token": token}), "token_invalid", token)
        self.assertEqual(h.calls, [])

    def test_token_from_header(self):
        h = protected()
        response = h.send(method="DELETE", headers={**SAME_ORIGIN, "x-csrf-token": GOOD})
        self.assertEqual(response["status"], "200 OK")

    def test_missing_or_unknown_session_is_rejected_even_with_a_valid_looking_token(self):
        h = protected()
        headers = {"sec-fetch-site": "same-origin", "x-csrf-token": GOOD}
        self.assertEqual(h.reason(headers=headers), "session_missing")
        self.assertEqual(h.reason(headers={**headers, "cookie": "sid=unknown"}), "session_missing")

    def test_provenance_is_checked_before_the_token(self):
        h = protected()
        headers = {"sec-fetch-site": "cross-site", "cookie": "sid=abc", "x-csrf-token": GOOD}
        self.assertEqual(h.reason(headers=headers), "cross_site")

    def test_token_from_form_field_and_body_stays_readable(self):
        h = protected()
        body = f"amount=10&_csrf={GOOD}&to=bob".encode()
        response = h.send(headers={**SAME_ORIGIN, **FORM}, body=body)
        self.assertEqual(response["status"], "200 OK")
        self.assertEqual(h.bodies, [body])

    def test_form_field_problems(self):
        h = protected()
        headers = {**SAME_ORIGIN, **FORM}
        self.assertEqual(h.reason(headers=headers, body=b"amount=10"), "token_missing")
        self.assertEqual(h.reason(headers=headers, body=b""), "token_missing")
        self.assertEqual(h.reason(headers=headers, body=b"_csrf=wrong"), "token_invalid")
        self.assertEqual(h.reason(headers=headers, body=b"_csrf="), "token_invalid")
        as_json = {**SAME_ORIGIN, "content-type": "application/json"}
        self.assertEqual(h.reason(headers=as_json, body=json.dumps({"_csrf": GOOD}).encode()), "token_missing")

    def test_header_wins_over_form_field(self):
        h = protected()
        headers = {**SAME_ORIGIN, **FORM, "x-csrf-token": "wrong"}
        self.assertEqual(h.reason(headers=headers, body=f"_csrf={GOOD}".encode()), "token_invalid")

    def test_oversized_or_unknown_length_form_body_gets_413(self):
        h = protected()
        headers = {**SAME_ORIGIN, **FORM}
        body = f"_csrf={GOOD}&pad={'a' * (70 * 1024)}".encode()
        response = h.send(headers=headers, body=body)
        self.assertEqual(response["status"], "413 Payload Too Large")
        self.assertEqual(json.loads(response["body"]), {"error": "body_too_large"})
        self.assertEqual(h.send(headers=headers, body=b"_csrf=x", content_length=False)["status"], "413 Payload Too Large")
        self.assertEqual(h.calls, [])


if __name__ == "__main__":
    unittest.main()
