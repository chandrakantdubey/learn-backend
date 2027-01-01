import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

CONFIG = {"allowed_origins": ["https://app.example.com"], "allow_credentials": True}


class CorsTest(unittest.TestCase):
    def test_not_a_cors_request(self):
        self.assertEqual(lesson.build_cors_headers({"method": "GET"}, CONFIG), {})

    def test_disallowed_origins_only_get_vary(self):
        for origin in ("https://evil.com", "https://app.example.com.evil.com", "null", "http://app.example.com"):
            self.assertEqual(lesson.build_cors_headers({"origin": origin, "method": "GET"}, CONFIG), {"Vary": "Origin"}, origin)

    def test_allowed_origin(self):
        self.assertEqual(lesson.build_cors_headers({"origin": "https://app.example.com", "method": "GET"}, CONFIG), {
            "Access-Control-Allow-Origin": "https://app.example.com",
            "Vary": "Origin",
            "Access-Control-Allow-Credentials": "true",
        })

    def test_preflight(self):
        h = lesson.build_cors_headers({"origin": "https://app.example.com", "method": "OPTIONS"}, {**CONFIG, "max_age": 60, "expose_headers": ["x-request-id", "etag"]})
        self.assertEqual(h["Access-Control-Allow-Methods"], "GET, POST, PUT, PATCH, DELETE")
        self.assertEqual(h["Access-Control-Allow-Headers"], "content-type, authorization")
        self.assertEqual(h["Access-Control-Max-Age"], "60")
        self.assertEqual(h["Access-Control-Expose-Headers"], "x-request-id, etag")

    def test_wildcard(self):
        h = lesson.build_cors_headers({"origin": "https://any.dev", "method": "GET"}, {"allowed_origins": ["*"]})
        self.assertEqual(h, {"Access-Control-Allow-Origin": "*"})
        with self.assertRaises(ValueError):
            lesson.build_cors_headers({"method": "GET"}, {"allowed_origins": ["*"], "allow_credentials": True})


class SecurityHeadersTest(unittest.TestCase):
    def test_defaults_and_hsts(self):
        h = lesson.security_headers()
        self.assertEqual(h["X-Content-Type-Options"], "nosniff")
        self.assertEqual(h["X-Frame-Options"], "DENY")
        self.assertEqual(h["Content-Security-Policy"], "default-src 'none'; frame-ancestors 'none'")
        self.assertEqual(h["Referrer-Policy"], "no-referrer")
        self.assertEqual(h["Cross-Origin-Resource-Policy"], "same-origin")
        self.assertNotIn("Strict-Transport-Security", h)
        self.assertEqual(lesson.security_headers(hsts=True)["Strict-Transport-Security"], "max-age=31536000; includeSubDomains")


class CsrfTest(unittest.TestCase):
    ALLOWED = ["https://app.example.com"]

    def check(self, method, headers):
        return lesson.is_same_origin_request(method, headers, self.ALLOWED)

    def test_safe_methods(self):
        for method in ("GET", "head", "OPTIONS"):
            self.assertTrue(self.check(method, {"sec-fetch-site": "cross-site"}), method)

    def test_fetch_metadata_wins(self):
        self.assertTrue(self.check("POST", {"sec-fetch-site": "same-origin"}))
        self.assertTrue(self.check("POST", {"sec-fetch-site": "none"}))
        self.assertFalse(self.check("POST", {"sec-fetch-site": "same-site", "origin": "https://app.example.com"}))
        self.assertFalse(self.check("DELETE", {"sec-fetch-site": "cross-site"}))

    def test_origin_fallback_and_missing_headers(self):
        self.assertTrue(self.check("POST", {"origin": "https://app.example.com"}))
        self.assertFalse(self.check("POST", {"origin": "https://evil.com"}))
        self.assertFalse(self.check("PUT", {}))


if __name__ == "__main__":
    unittest.main()
