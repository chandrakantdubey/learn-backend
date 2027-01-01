import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)


ITEMS = [{"id": i * 2} for i in range(1, 8)]  # ids 2, 4, ..., 14


class PaginationTest(unittest.TestCase):
    def test_cursor_round_trip_and_format(self):
        c = lesson.encode_cursor(42)
        self.assertEqual(lesson.decode_cursor(c), 42)
        self.assertRegex(c, r"^[A-Za-z0-9_-]+$")

    def test_invalid_cursors(self):
        import base64

        def enc(s):
            return base64.urlsafe_b64encode(s.encode()).decode().rstrip("=")

        for bad in ["!!!", "", enc("not json"), enc('{"x":1}'), enc('{"id":"7"}'), enc('{"id":true}')]:
            with self.assertRaises(ValueError, msg=bad):
                lesson.decode_cursor(bad)

    def test_first_page(self):
        page = lesson.paginate(ITEMS, limit=3)
        self.assertEqual([i["id"] for i in page["items"]], [2, 4, 6])
        self.assertEqual(lesson.decode_cursor(page["next_cursor"]), 6)

    def test_walk_all_pages(self):
        seen, cursor = [], None
        while True:
            page = lesson.paginate(ITEMS, limit=3, cursor=cursor)
            seen += [i["id"] for i in page["items"]]
            cursor = page["next_cursor"]
            if cursor is None:
                break
        self.assertEqual(seen, [2, 4, 6, 8, 10, 12, 14])

    def test_exact_last_page_has_no_cursor(self):
        page = lesson.paginate(ITEMS, limit=7)
        self.assertIsNone(page["next_cursor"])
        self.assertEqual(len(page["items"]), 7)

    def test_stable_when_rows_are_inserted_before_the_cursor(self):
        page = lesson.paginate(ITEMS, limit=3)
        grown = [{"id": 1}] + ITEMS
        nxt = lesson.paginate(grown, limit=3, cursor=page["next_cursor"])
        self.assertEqual([i["id"] for i in nxt["items"]], [8, 10, 12])

    def test_limit_is_clamped(self):
        many = [{"id": i} for i in range(1, 301)]
        self.assertEqual(len(lesson.paginate(many, limit=1000)["items"]), 100)
        self.assertEqual(len(lesson.paginate(many, limit=0)["items"]), 1)
        self.assertEqual(lesson.paginate([])["items"], [])

    def test_bad_cursor_raises(self):
        with self.assertRaises(ValueError):
            lesson.paginate(ITEMS, cursor="garbage!")


if __name__ == "__main__":
    unittest.main()
