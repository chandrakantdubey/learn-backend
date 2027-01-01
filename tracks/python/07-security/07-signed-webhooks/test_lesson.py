import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

import hashlib
import hmac


class WebhookTest(unittest.TestCase):
    def reason(self, header, body="{}", secret="whsec", now=1000, **kw):
        with self.assertRaises(lesson.WebhookError) as ctx:
            lesson.verify_webhook(secret, header, body, now, **kw)
        return ctx.exception.reason

    def test_header_format(self):
        h = lesson.sign_webhook("whsec", 1000, '{"a":1}')
        want = hmac.new(b"whsec", b'1000.{"a":1}', hashlib.sha256).hexdigest()
        self.assertEqual(h, f"t=1000,v1={want}")

    def test_valid_signature_passes(self):
        h = lesson.sign_webhook("whsec", 1000, "body")
        self.assertIsNone(lesson.verify_webhook("whsec", h, "body", 1000))
        self.assertIsNone(lesson.verify_webhook("whsec", h, "body", 1300))

    def test_tampered_body_or_wrong_secret(self):
        h = lesson.sign_webhook("whsec", 1000, "body")
        self.assertEqual(self.reason(h, "bodY", now=1000), "bad_signature")
        self.assertEqual(self.reason(h, "body", secret="other", now=1000), "bad_signature")

    def test_replay_outside_tolerance_is_stale_in_both_directions(self):
        h = lesson.sign_webhook("whsec", 1000, "body")
        self.assertEqual(self.reason(h, "body", now=1301), "stale")
        self.assertEqual(self.reason(h, "body", now=699), "stale")
        self.assertIsNone(lesson.verify_webhook("whsec", h, "body", 1301, tolerance=400))

    def test_rotation_accepts_any_matching_signature(self):
        good = lesson.sign_webhook("new", 1000, "b").split("v1=")[1]
        h = f"t=1000,v1={'0' * 64},v1={good},extra=1"
        self.assertIsNone(lesson.verify_webhook("new", h, "b", 1000))

    def test_malformed(self):
        for h in ["", "v1=abc", "t=1000", "t=abc,v1=ff", "garbage"]:
            self.assertEqual(self.reason(h), "malformed", h)

    def test_signature_checked_before_staleness(self):
        h = lesson.sign_webhook("whsec", 1000, "body")
        self.assertEqual(self.reason(h, "x", now=9999), "bad_signature")


if __name__ == "__main__":
    unittest.main()
