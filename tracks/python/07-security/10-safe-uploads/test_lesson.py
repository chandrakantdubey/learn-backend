import io
import os
import sys
import tempfile
import unittest
import warnings
import zipfile

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

PNG = b"\x89PNG\r\n\x1a\n\x00\x00\x00\x0d"
JPEG = b"\xff\xd8\xff\xe0\x00\x10"
PDF = b"%PDF-1.7\n%..."
ZIP = b"PK\x03\x04\x14\x00"


def build_zip(entries):
    """entries: dicts with name, data, and optional deflate and mode."""
    buf = io.BytesIO()
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")  # duplicate names warn
        with zipfile.ZipFile(buf, "w") as z:
            for e in entries:
                info = zipfile.ZipInfo(e["name"])
                info.create_system = 3
                info.external_attr = (e.get("mode", 0o100644) & 0xFFFF) << 16
                method = zipfile.ZIP_DEFLATED if e.get("deflate") else zipfile.ZIP_STORED
                data = e.get("data", b"")
                z.writestr(info, data.encode() if isinstance(data, str) else data, compress_type=method)
    return buf.getvalue()


def tree(root):
    out = []
    for base, dirs, files in os.walk(root):
        rel = os.path.relpath(base, root)
        prefix = "" if rel == "." else rel.replace(os.sep, "/") + "/"
        out += [prefix + d + "/" for d in dirs] + [prefix + f for f in files]
    return sorted(out)


class TempCase(unittest.TestCase):
    def temp(self):
        d = tempfile.TemporaryDirectory()
        self.addCleanup(d.cleanup)
        return d.name

    def assertRejected(self, data, code, **limits):
        parent = self.temp()
        dest = os.path.join(parent, "dest")
        with self.assertRaises(lesson.ArchiveError, msg=code) as ctx:
            lesson.extract_zip(data, dest, **limits)
        self.assertEqual(ctx.exception.code, code)
        self.assertEqual(tree(dest) if os.path.exists(dest) else [], [], "nothing may be written")
        self.assertLessEqual(set(os.listdir(parent)), {"dest"})


class StorageNameTest(unittest.TestCase):
    def test_format(self):
        r = bytes(range(16))
        self.assertEqual(lesson.storage_name("png", r), "000102030405060708090a0b0c0d0e0f.png")
        self.assertEqual(lesson.storage_name("jpeg", r), "000102030405060708090a0b0c0d0e0f.jpg")
        self.assertEqual(lesson.storage_name("pdf", r), "000102030405060708090a0b0c0d0e0f.pdf")
        self.assertEqual(lesson.storage_name("zip", b"\xff" * 16), "f" * 32 + ".zip")

    def test_rejects_bad_input(self):
        self.assertEqual(lesson.storage_name("png", bytes(16)), "0" * 32 + ".png")
        for kind in ["exe", "php", "", None]:
            with self.assertRaises(ValueError, msg=repr(kind)):
                lesson.storage_name(kind, bytes(16))
        for r in [bytes(15), bytes(17), None, "0" * 16]:
            with self.assertRaises(ValueError, msg=repr(r)):
                lesson.storage_name("png", r)


class SanitizeDisplayNameTest(unittest.TestCase):
    def check(self, given, want):
        self.assertEqual(lesson.sanitize_display_name(given), want, repr(given))

    def test_last_component(self):
        self.check("report.pdf", "report.pdf")
        self.check("../../etc/passwd", "passwd")
        self.check("C:\\Users\\ann\\holiday photo.png", "holiday photo.png")
        self.check("/var/www/x.php", "x.php")
        self.check("a/b\\c/d.txt", "d.txt")

    def test_controls_bidi_and_reserved(self):
        self.check("a\0b.txt", "ab.txt")
        self.check("evil\u202Egpj.exe", "evilgpj.exe")
        self.check("a\u200Bb\uFEFF.txt", "ab.txt")
        self.check("bell\x07.txt", "bell.txt")
        self.check("<img src=x>.png", "_img src=x_.png")
        self.check('a:b"c|d?e*f.txt', "a_b_c_d_e_f.txt")

    def test_whitespace_and_dots(self):
        self.check("  my   file \t name .txt  ", "my file name .txt")
        self.check("line1\nline2.txt", "line1 line2.txt")
        self.check("a \0 b", "a  b")
        self.check(".htaccess", "htaccess")
        self.check("...hidden.", "hidden")
        self.check("name.txt. .", "name.txt")

    def test_fallback_and_length(self):
        for empty in ["", "   ", "..", ".", "/", "a/", "\u202E", "\0\0"]:
            self.check(empty, "upload")
        self.check("a" * 300, "a" * 100)
        self.check("é" * 150, "é" * 100)
        self.check("😀" * 150, "😀" * 100)
        self.check("a" * 99 + " .txt", "a" * 99)
        self.check("ünïcode-名前.txt", "ünïcode-名前.txt")


class DetectTypeTest(unittest.TestCase):
    def test_known(self):
        self.assertEqual(lesson.detect_type(PNG), "png")
        self.assertEqual(lesson.detect_type(JPEG), "jpeg")
        self.assertEqual(lesson.detect_type(PDF), "pdf")
        self.assertEqual(lesson.detect_type(ZIP), "zip")
        self.assertEqual(lesson.detect_type(b"PK\x05\x06\x00\x00"), "zip")
        self.assertEqual(lesson.detect_type(bytearray(PNG)), "png")

    def test_unknown(self):
        for data in [b"", b"<html><script>alert(1)</script>", b"GIF89a", PNG[:7], JPEG[:2], b"%PDF", b" %PDF-1.4", b"PK\x01\x02", None, "text"]:
            self.assertIsNone(lesson.detect_type(data), repr(data))


class ValidateUploadTest(unittest.TestCase):
    def test_agreement(self):
        self.assertEqual(lesson.validate_upload("image/png", PNG), "png")
        self.assertEqual(lesson.validate_upload("IMAGE/JPEG", JPEG), "jpeg")
        self.assertEqual(lesson.validate_upload("application/pdf; charset=binary", PDF), "pdf")
        self.assertEqual(lesson.validate_upload(" application/zip ", ZIP), "zip")
        self.assertEqual(lesson.validate_upload("application/x-zip-compressed", ZIP), "zip")

    def test_unsupported_content(self):
        html = b"<html><script>alert(1)</script></html>"
        for declared in ["image/png", "text/html", None]:
            with self.assertRaises(lesson.UploadError) as ctx:
                lesson.validate_upload(declared, html)
            self.assertEqual(ctx.exception.code, "unsupported")
        with self.assertRaises(lesson.UploadError) as ctx:
            lesson.validate_upload("image/png", b"")
        self.assertEqual(ctx.exception.code, "unsupported")

    def test_mismatch(self):
        for declared, data in [("image/png", PDF), ("image/jpeg", PNG), ("application/octet-stream", PNG), (None, PNG), ("", ZIP)]:
            with self.assertRaises(lesson.UploadError, msg=repr(declared)) as ctx:
                lesson.validate_upload(declared, data)
            self.assertEqual(ctx.exception.code, "mismatch")


class ReadLimitedTest(unittest.TestCase):
    def test_within_limit(self):
        self.assertEqual(lesson.read_limited(iter([b"abc", b"def"]), 6), b"abcdef")
        self.assertEqual(lesson.read_limited(iter([]), 0), b"")
        self.assertEqual(lesson.read_limited(iter([bytearray(b"\x01\x02\x03")]), 10), b"\x01\x02\x03")
        self.assertIsInstance(lesson.read_limited(iter([b"x"]), 1), bytes)

    def test_stops_reading_at_the_limit(self):
        state = {"pulled": 0, "closed": False}

        def endless():
            try:
                while True:
                    state["pulled"] += 1
                    yield b"\0" * 4
            finally:
                state["closed"] = True

        with self.assertRaises(lesson.UploadError) as ctx:
            lesson.read_limited(endless(), 10)
        self.assertEqual(ctx.exception.code, "too_large")
        self.assertLessEqual(state["pulled"], 3)
        self.assertTrue(state["closed"], "the source must be released")
        for chunks, limit in [([b"abcdefg"], 6), ([b"a"], 0)]:
            with self.assertRaises(lesson.UploadError):
                lesson.read_limited(iter(chunks), limit)


class SafeEntryNameTest(unittest.TestCase):
    def test_normalizes(self):
        for given, want in [
            ("a.txt", "a.txt"), ("dir/a.txt", "dir/a.txt"), ("./dir//a.txt", "dir/a.txt"), ("a/../b.txt", "b.txt"),
            ("dir/", "dir/"), ("dir/sub/../", "dir/"), ("dir\\a.txt", "dir/a.txt"), ("..hidden", "..hidden"), ("a..b/c", "a..b/c"),
        ]:
            self.assertEqual(lesson.safe_entry_name(given), want, given)

    def test_rejects(self):
        bad = [
            "../evil.txt", "a/../../evil.txt", "..", "../", "a/b/../../../x", "/etc/passwd", "//server/share", "\\windows\\x",
            "..\\evil.txt", "a\\..\\..\\evil.txt", "C:\\x.txt", "c:/x.txt", "C:x.txt", "a\0b", "", ".", "./", "/", "a/..",
        ]
        for name in bad:
            with self.assertRaises(lesson.ArchiveError, msg=repr(name)) as ctx:
                lesson.safe_entry_name(name)
            self.assertEqual(ctx.exception.code, "path")


class ExtractZipTest(TempCase):
    def test_extracts_files_and_directories(self):
        dest = os.path.join(self.temp(), "out")
        data = build_zip([
            {"name": "docs/", "mode": 0o040755},
            {"name": "docs/readme.txt", "data": "hello", "deflate": True},
            {"name": "data.bin", "data": bytes([0, 1, 2, 3])},
            {"name": "deep/er/file.txt", "data": "nested", "deflate": True},
            {"name": "./rel/../norm.txt", "data": "normalized"},
            {"name": "empty.txt"},
        ])
        written = lesson.extract_zip(data, dest)
        self.assertEqual(written, ["docs/readme.txt", "data.bin", "deep/er/file.txt", "norm.txt", "empty.txt"])
        with open(os.path.join(dest, "docs", "readme.txt")) as f:
            self.assertEqual(f.read(), "hello")
        with open(os.path.join(dest, "data.bin"), "rb") as f:
            self.assertEqual(f.read(), bytes([0, 1, 2, 3]))
        with open(os.path.join(dest, "deep", "er", "file.txt")) as f:
            self.assertEqual(f.read(), "nested")
        with open(os.path.join(dest, "norm.txt")) as f:
            self.assertEqual(f.read(), "normalized")
        self.assertTrue(os.path.isdir(os.path.join(dest, "docs")))
        self.assertEqual(os.path.getsize(os.path.join(dest, "empty.txt")), 0)

    def test_zip_slip_names(self):
        for name in ["../evil.txt", "a/../../evil.txt", "/tmp/evil.txt", "..\\evil.txt", "C:\\evil.txt"]:
            self.assertRejected(build_zip([{"name": name, "data": "x"}]), "path")

    def test_nothing_created_outside(self):
        parent = self.temp()
        with self.assertRaises(lesson.ArchiveError):
            lesson.extract_zip(build_zip([{"name": "../evil.txt", "data": "x"}]), os.path.join(parent, "dest"))
        self.assertNotIn("evil.txt", os.listdir(parent))

    def test_all_or_nothing(self):
        data = build_zip([
            {"name": "good1.txt", "data": "a"},
            {"name": "good2.txt", "data": "b", "deflate": True},
            {"name": "../bad.txt", "data": "c"},
        ])
        self.assertRejected(data, "path")

    def test_symlinks(self):
        self.assertRejected(build_zip([{"name": "link", "data": "/etc/passwd", "mode": 0o120777}]), "symlink")
        self.assertRejected(build_zip([{"name": "ok.txt", "data": "a"}, {"name": "dir/link", "data": "../..", "mode": 0o120755}]), "symlink")

    def test_duplicates(self):
        self.assertRejected(build_zip([{"name": "a.txt", "data": "1"}, {"name": "a.txt", "data": "2"}]), "duplicate")
        self.assertRejected(build_zip([{"name": "a.txt", "data": "1"}, {"name": "./a.txt", "data": "2"}]), "duplicate")
        self.assertRejected(build_zip([{"name": "a", "data": "1"}, {"name": "a/", "mode": 0o040755}]), "duplicate")

    def test_entry_count(self):
        many = [{"name": f"f{i}.txt", "data": str(i)} for i in range(5)]
        self.assertRejected(build_zip(many), "entries", max_entries=4)
        dest = os.path.join(self.temp(), "out")
        self.assertEqual(len(lesson.extract_zip(build_zip(many), dest, max_entries=5)), 5)
        self.assertRejected(build_zip([{"name": "d/", "mode": 0o040755}, {"name": "d/a", "data": "x"}]), "entries", max_entries=1)
        self.assertRejected(build_zip([{"name": f"f{i}"} for i in range(101)]), "entries")

    def test_total_size(self):
        two = build_zip([{"name": "a", "data": "x" * 600}, {"name": "b", "data": "y" * 600}])
        self.assertRejected(two, "size", max_total_bytes=1000)
        self.assertRejected(build_zip([{"name": "a", "data": "x" * 1001}]), "size", max_total_bytes=1000)
        dest = os.path.join(self.temp(), "out")
        self.assertEqual(len(lesson.extract_zip(two, dest, max_total_bytes=1200)), 2)

    def test_zip_bomb_ratio(self):
        bomb = build_zip([{"name": "zeros.bin", "data": bytes(1024 * 1024), "deflate": True}])
        self.assertLess(len(bomb), 5000)
        self.assertRejected(bomb, "ratio")
        self.assertRejected(bomb, "ratio", max_total_bytes=100 * 1024 * 1024)
        dest = os.path.join(self.temp(), "out")
        self.assertEqual(lesson.extract_zip(bomb, dest, max_ratio=100000), ["zeros.bin"])

    def test_ratio_is_per_entry_and_allows_text(self):
        text = "the quick brown fox jumps over the lazy dog. " * 20
        data = build_zip([{"name": "fox.txt", "data": text, "deflate": True}])
        dest = os.path.join(self.temp(), "out")
        self.assertEqual(lesson.extract_zip(data, dest, max_ratio=100), ["fox.txt"])
        self.assertRejected(data, "ratio", max_ratio=2)

    def test_zero_compressed_size(self):
        data = bytearray(build_zip([{"name": "a", "data": "hello"}]))
        cd = data.index(b"PK\x01\x02")
        data[cd + 20 : cd + 24] = b"\0\0\0\0"
        with self.assertRaises(lesson.ArchiveError) as ctx:
            lesson.extract_zip(bytes(data), os.path.join(self.temp(), "out"))
        self.assertEqual(ctx.exception.code, "ratio")


if __name__ == "__main__":
    unittest.main()
