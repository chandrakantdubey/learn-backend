import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

RULES = {
    "sortable": ["created", "name"],
    "filterable": {"status": ["open", "closed"], "priority": ["low", "high"]},
}


class QueryTest(unittest.TestCase):
    def test_valid_query(self):
        r = lesson.parse_list_query({"sort": "-created,name", "status": "open,closed", "priority": "high"}, RULES)
        self.assertEqual(r, {
            "ok": True,
            "sort": [("created", "desc"), ("name", "asc")],
            "filters": {"status": ["open", "closed"], "priority": ["high"]},
            "errors": {},
        })

    def test_empty_query(self):
        self.assertEqual(lesson.parse_list_query({}, RULES), {"ok": True, "sort": [], "filters": {}, "errors": {}})

    def test_invalid_sort_field_including_injection(self):
        for bad in ["password", "name; DROP TABLE users", "-secret", "created,created"]:
            r = lesson.parse_list_query({"sort": bad}, RULES)
            self.assertFalse(r["ok"], bad)
            self.assertEqual(r["errors"], {"sort": "invalid_sort_field"}, bad)

    def test_invalid_filter_value(self):
        r = lesson.parse_list_query({"status": "open,archived", "priority": ""}, RULES)
        self.assertEqual(r["errors"], {"status": "invalid_value", "priority": "invalid_value"})

    def test_unknown_parameter(self):
        r = lesson.parse_list_query({"role": "admin", "status": "open"}, RULES)
        self.assertEqual(r["errors"], {"role": "unknown_parameter"})
        self.assertEqual((r["sort"], r["filters"]), ([], {}))

    def test_all_errors_reported_together(self):
        r = lesson.parse_list_query({"sort": "x", "status": "z", "foo": "1"}, RULES)
        self.assertEqual(r["errors"], {"sort": "invalid_sort_field", "status": "invalid_value", "foo": "unknown_parameter"})

    def test_blank_sort_entries_are_ignored(self):
        r = lesson.parse_list_query({"sort": " name , ,"}, RULES)
        self.assertEqual(r["sort"], [("name", "asc")])


if __name__ == "__main__":
    unittest.main()
