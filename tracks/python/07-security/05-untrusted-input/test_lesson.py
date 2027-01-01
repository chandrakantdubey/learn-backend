import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

class SafeJoinTest(unittest.TestCase):
    def test_normal_paths(self):
        self.assertEqual(lesson.safe_join("/srv/uploads", "a.txt"), "/srv/uploads/a.txt")
        self.assertEqual(lesson.safe_join("/srv/uploads/", "dir/a.txt"), "/srv/uploads/dir/a.txt")
        self.assertEqual(lesson.safe_join("/srv/uploads", "a/../b.txt"), "/srv/uploads/b.txt")
        self.assertEqual(lesson.safe_join("/srv/uploads", ""), "/srv/uploads")
        self.assertEqual(lesson.safe_join("/srv/uploads", "."), "/srv/uploads")

    def test_escapes_are_rejected(self):
        for bad in ["../x", "a/../../x", "..", "/etc/passwd", "..\\x", "a\\..\\..\\x", "ok\x00.txt", "../../etc/passwd"]:
            with self.assertRaises(lesson.PathError, msg=repr(bad)):
                lesson.safe_join("/srv/uploads", bad)

    def test_dotdot_inside_a_name_is_fine(self):
        self.assertEqual(lesson.safe_join("/srv", "..hidden"), "/srv/..hidden")
        self.assertEqual(lesson.safe_join("/srv", "a..b/c"), "/srv/a..b/c")


class CheckUrlTest(unittest.TestCase):
    def reason(self, url, allowed=None):
        with self.assertRaises(lesson.UnsafeURL) as ctx:
            lesson.check_url(url, allowed)
        return ctx.exception.reason

    def test_public_urls_pass(self):
        self.assertIsNone(lesson.check_url("https://example.com/path?q=1"))
        self.assertIsNone(lesson.check_url("http://93.184.216.34/"))
        self.assertIsNone(lesson.check_url("https://api.example.com/x", ["API.example.com"]))

    def test_scheme(self):
        for url in ["file:///etc/passwd", "ftp://example.com/", "gopher://example.com/", "javascript:alert(1)"]:
            self.assertIn(self.reason(url), ("scheme", "malformed"), url)
        self.assertEqual(self.reason("file:///etc/passwd"), "malformed")
        self.assertEqual(self.reason("ftp://example.com/"), "scheme")

    def test_userinfo_trick(self):
        self.assertEqual(self.reason("http://allowed.com@evil.com/", ["evil.com"]), "userinfo")
        self.assertEqual(self.reason("https://user:pw@example.com/"), "userinfo")

    def test_allowlist(self):
        self.assertEqual(self.reason("https://evil.com/", ["example.com"]), "host_not_allowed")
        self.assertEqual(self.reason("https://sub.example.com/", ["example.com"]), "host_not_allowed")

    def test_private_and_special_addresses(self):
        for url in [
            "http://localhost/", "http://app.localhost/", "http://127.0.0.1:8080/", "http://10.0.0.5/",
            "http://192.168.1.1/", "http://172.16.0.1/", "http://169.254.169.254/latest/meta-data/",
            "http://0.0.0.0/", "http://[::1]/", "http://[fe80::1]/",
        ]:
            self.assertEqual(self.reason(url), "private_address", url)

    def test_malformed(self):
        for url in ["", "not a url", "http://", "http://example.com:99999/"]:
            self.assertEqual(self.reason(url), "malformed", url)


if __name__ == "__main__":
    unittest.main()
