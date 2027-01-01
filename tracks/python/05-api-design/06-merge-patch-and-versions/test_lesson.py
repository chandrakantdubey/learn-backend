import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

class PatchTest(unittest.TestCase):
    def test_rfc_7396_examples(self):
        target = {"title": "Goodbye!", "author": {"givenName": "John", "familyName": "Doe"}, "tags": ["example", "sample"], "content": "This will be unchanged"}
        patch = {"title": "Hello!", "phoneNumber": "+01-123-456-7890", "author": {"familyName": None}, "tags": ["example"]}
        self.assertEqual(lesson.merge_patch(target, patch), {
            "title": "Hello!",
            "author": {"givenName": "John"},
            "tags": ["example"],
            "content": "This will be unchanged",
            "phoneNumber": "+01-123-456-7890",
        })

    def test_non_object_patch_replaces(self):
        self.assertEqual(lesson.merge_patch({"a": 1}, [1, 2]), [1, 2])
        self.assertEqual(lesson.merge_patch({"a": 1}, "x"), "x")
        self.assertEqual(lesson.merge_patch({"a": "b"}, {"a": None}), {})

    def test_object_patch_over_non_object_target(self):
        self.assertEqual(lesson.merge_patch("text", {"a": {"b": None, "c": 1}}), {"a": {"c": 1}})

    def test_inputs_are_not_mutated(self):
        target = {"a": {"b": 1}}
        patch = {"a": {"b": None, "c": [1]}}
        lesson.merge_patch(target, patch)
        self.assertEqual(target, {"a": {"b": 1}})
        self.assertEqual(patch, {"a": {"b": None, "c": [1]}})

    def test_result_does_not_share_state_with_the_patch(self):
        patch = {"list": [1]}
        result = lesson.merge_patch({}, patch)
        result["list"].append(2)
        self.assertEqual(patch["list"], [1])

    def test_apply_bumps_the_version(self):
        res = {"version": 3, "data": {"name": "a", "x": 1}}
        out = lesson.apply_patch(res, {"x": None, "y": 2}, 3)
        self.assertEqual(out, {"version": 4, "data": {"name": "a", "y": 2}})
        self.assertEqual(res, {"version": 3, "data": {"name": "a", "x": 1}})

    def test_stale_version_conflicts(self):
        with self.assertRaises(lesson.VersionConflict):
            lesson.apply_patch({"version": 3, "data": {}}, {"a": 1}, 2)

    def test_patch_must_be_an_object(self):
        with self.assertRaises(ValueError):
            lesson.apply_patch({"version": 1, "data": {}}, [1], 1)


if __name__ == "__main__":
    unittest.main()
