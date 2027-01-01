import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

import base64
import hashlib


class Pbkdf2Test(unittest.TestCase):
    def test_matches_known_vectors(self):
        self.assertEqual(lesson.pbkdf2(b"password", b"salt", 1, 32).hex(), "120fb6cffcf8b32c43e7225256c4f837a86548c92ccc35480805987cb70be17b")
        self.assertEqual(lesson.pbkdf2(b"password", b"salt", 4096, 32).hex(), "c5e478d59288c841aa530db6845c4c8d962893a001ce4e11a4963873aa98134a")

    def test_multiple_blocks_and_odd_lengths(self):
        pw, salt = b"passwordPASSWORDpassword", b"saltSALTsaltSALTsaltSALTsaltSALTsalt"
        self.assertEqual(lesson.pbkdf2(pw, salt, 2, 64), hashlib.pbkdf2_hmac("sha256", pw, salt, 2, 64))
        for dklen in (1, 20, 33, 48):
            self.assertEqual(lesson.pbkdf2(b"pw", b"s", 3, dklen), hashlib.pbkdf2_hmac("sha256", b"pw", b"s", 3, dklen))


class PasswordTest(unittest.TestCase):
    def test_format(self):
        enc = lesson.hash_password("hunter2", salt=b"0123456789abcdef", iterations=1000)
        prefix, iterations, salt, digest = enc.split("$")
        self.assertEqual((prefix, iterations), ("pbkdf2_sha256", "1000"))
        self.assertEqual(base64.b64decode(salt), b"0123456789abcdef")
        self.assertEqual(base64.b64decode(digest), hashlib.pbkdf2_hmac("sha256", b"hunter2", b"0123456789abcdef", 1000, 32))

    def test_verify(self):
        enc = lesson.hash_password("hunter2", iterations=1000)
        self.assertTrue(lesson.verify_password("hunter2", enc))
        self.assertFalse(lesson.verify_password("hunter3", enc))
        self.assertFalse(lesson.verify_password("", enc))

    def test_random_salt_makes_hashes_differ(self):
        a = lesson.hash_password("same", iterations=10)
        b = lesson.hash_password("same", iterations=10)
        self.assertNotEqual(a, b)
        self.assertTrue(lesson.verify_password("same", a) and lesson.verify_password("same", b))

    def test_unicode_passwords(self):
        enc = lesson.hash_password("pässwörd✓", iterations=10)
        self.assertTrue(lesson.verify_password("pässwörd✓", enc))

    def test_malformed_hashes_never_raise(self):
        for bad in ["", "garbage", "pbkdf2_sha256$x$y$z", "pbkdf2_sha256$0$AA==$AA==", "md5$1000$AA==$AA==", "pbkdf2_sha256$10$!!$!!", "a$b", None, 5]:
            self.assertFalse(lesson.verify_password("x", bad), bad)

    def test_needs_rehash(self):
        enc = lesson.hash_password("x", iterations=1000)
        self.assertTrue(lesson.needs_rehash(enc, 2000))
        self.assertFalse(lesson.needs_rehash(enc, 1000))
        self.assertTrue(lesson.needs_rehash("garbage", 1))


if __name__ == "__main__":
    unittest.main()
