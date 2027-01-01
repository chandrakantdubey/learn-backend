import base64
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)


def b64(obj):
    return base64.urlsafe_b64encode(json.dumps(obj).encode()).rstrip(b"=").decode()


class TokenTest(unittest.TestCase):
    def reason(self, token, secret="s3cret", now=1000):
        with self.assertRaises(lesson.TokenError) as ctx:
            lesson.verify(token, secret, now)
        return ctx.exception.reason

    def test_round_trip_adds_exp(self):
        token = lesson.sign({"sub": "u1"}, "s3cret", 1000, 60)
        self.assertEqual(lesson.verify(token, "s3cret", 1030), {"sub": "u1", "exp": 1060})

    def test_shape_is_three_url_safe_parts(self):
        token = lesson.sign({"sub": "u1"}, "s3cret", 1000, 60)
        self.assertEqual(len(token.split(".")), 3)
        self.assertNotIn("=", token)
        header = json.loads(base64.urlsafe_b64decode(token.split(".")[0] + "=="))
        self.assertEqual(header["alg"], "HS256")

    def test_payload_is_not_mutated(self):
        payload = {"sub": "u1"}
        lesson.sign(payload, "s", 1, 1)
        self.assertEqual(payload, {"sub": "u1"})

    def test_expiry_boundary(self):
        token = lesson.sign({}, "s3cret", 1000, 60)
        lesson.verify(token, "s3cret", 1059)
        self.assertEqual(self.reason(token, now=1060), "expired")

    def test_wrong_secret_and_tampering(self):
        token = lesson.sign({"role": "user"}, "s3cret", 1000, 60)
        self.assertEqual(self.reason(token, secret="other"), "bad_signature")
        h, _, s = token.split(".")
        forged = f"{h}.{b64({'role': 'admin', 'exp': 9999})}.{s}"
        self.assertEqual(self.reason(forged), "bad_signature")

    def test_malformed(self):
        for bad in ["", "a.b", "a.b.c.d", "!!.!!.!!", None]:
            self.assertEqual(self.reason(bad), "malformed", bad)

    def test_alg_none_is_rejected(self):
        token = f"{b64({'alg': 'none'})}.{b64({'exp': 9999})}."
        self.assertEqual(self.reason(token), "malformed")

    def test_signature_checked_before_expiry(self):
        token = lesson.sign({}, "s3cret", 0, 1)
        self.assertEqual(self.reason(token, secret="other", now=500), "bad_signature")


if __name__ == "__main__":
    unittest.main()
