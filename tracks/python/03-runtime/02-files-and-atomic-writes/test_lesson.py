import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

import json
import tempfile


class FilesTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = self.tmp.name
        self.path = os.path.join(self.dir, "config.json")

    def tearDown(self):
        self.tmp.cleanup()

    def leftovers(self):
        return sorted(n for n in os.listdir(self.dir) if n != "config.json")

    def test_read_missing_returns_fallback(self):
        self.assertEqual(lesson.read_json(self.path, {"default": True}), {"default": True})

    def test_read_invalid_json_raises(self):
        with open(self.path, "w") as f:
            f.write("{nope")
        with self.assertRaises(ValueError):
            lesson.read_json(self.path, {})

    def test_read_other_errors_are_not_hidden(self):
        with self.assertRaises(IsADirectoryError if os.name != "nt" else PermissionError):
            lesson.read_json(self.dir, {})

    def test_write_then_read_round_trip(self):
        lesson.write_json_atomic(self.path, {"b": [1, 2], "a": "é"})
        with open(self.path, encoding="utf-8") as f:
            text = f.read()
        self.assertEqual(text, json.dumps({"b": [1, 2], "a": "é"}, indent=2) + "\n")
        self.assertEqual(lesson.read_json(self.path, None), {"b": [1, 2], "a": "é"})
        self.assertEqual(self.leftovers(), [])

    def test_overwrite_replaces_the_whole_file(self):
        lesson.write_json_atomic(self.path, {"long": "x" * 1000})
        lesson.write_json_atomic(self.path, {"short": 1})
        self.assertEqual(lesson.read_json(self.path, None), {"short": 1})

    def test_failure_leaves_the_original_and_no_temp_files(self):
        lesson.write_json_atomic(self.path, {"version": 1})
        with self.assertRaises(TypeError):
            lesson.write_json_atomic(self.path, {"bad": object()})
        self.assertEqual(lesson.read_json(self.path, None), {"version": 1})
        self.assertEqual(self.leftovers(), [])

    def test_failure_during_replace_cleans_up(self):
        lesson.write_json_atomic(self.path, {"version": 1})
        real = os.replace

        def broken(src, dst):
            raise OSError("disk full")

        os.replace = broken
        try:
            with self.assertRaises(OSError):
                lesson.write_json_atomic(self.path, {"version": 2})
        finally:
            os.replace = real
        self.assertEqual(lesson.read_json(self.path, None), {"version": 1})
        self.assertEqual(self.leftovers(), [])


class LockTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.lock = os.path.join(self.tmp.name, "job.lock")

    def tearDown(self):
        self.tmp.cleanup()

    def test_lock_runs_and_removes(self):
        self.assertEqual(lesson.with_file_lock(self.lock, lambda: (os.path.exists(self.lock), "done")), (True, "done"))
        self.assertFalse(os.path.exists(self.lock))

    def test_lock_is_removed_when_fn_raises(self):
        def boom():
            raise RuntimeError("x")

        with self.assertRaises(RuntimeError):
            lesson.with_file_lock(self.lock, boom)
        self.assertFalse(os.path.exists(self.lock))

    def test_existing_lock_is_refused_and_kept(self):
        open(self.lock, "w").close()
        ran = []
        with self.assertRaises(lesson.LockedError):
            lesson.with_file_lock(self.lock, lambda: ran.append(1))
        self.assertEqual(ran, [])
        self.assertTrue(os.path.exists(self.lock))

    def test_nested_lock_on_same_path_fails(self):
        with self.assertRaises(lesson.LockedError):
            lesson.with_file_lock(self.lock, lambda: lesson.with_file_lock(self.lock, lambda: None))
        self.assertFalse(os.path.exists(self.lock))


if __name__ == "__main__":
    unittest.main()
