import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

ORDERS = [
    {"id": 1, "user": "ann", "status": "paid"},
    {"id": 2, "user": "bob", "status": "new"},
    {"id": 3, "user": "ann", "status": "new"},
    {"id": 4, "user": "cy", "status": "paid"},
]


class ReshapeTest(unittest.TestCase):
    def test_group_by_keeps_order(self):
        groups = lesson.group_by(ORDERS, lambda o: o["user"])
        self.assertEqual(list(groups), ["ann", "bob", "cy"])
        self.assertEqual([o["id"] for o in groups["ann"]], [1, 3])
        self.assertEqual(lesson.group_by([], lambda o: o), {})

    def test_index_by_last_wins(self):
        index = lesson.index_by(ORDERS, lambda o: o["user"])
        self.assertEqual(index["ann"]["id"], 3)
        self.assertEqual(len(index), 3)

    def test_count_by(self):
        self.assertEqual(lesson.count_by(ORDERS, lambda o: o["status"]), {"paid": 2, "new": 2})
        self.assertEqual(list(lesson.count_by(ORDERS, lambda o: o["user"])), ["ann", "bob", "cy"])

    def test_pick_and_omit_do_not_mutate(self):
        user = {"id": 7, "email": "a@x.com", "password_hash": "h", "name": "Ann"}
        self.assertEqual(lesson.pick(user, ["name", "id", "missing"]), {"name": "Ann", "id": 7})
        self.assertEqual(list(lesson.pick(user, ["name", "id"])), ["name", "id"])
        self.assertEqual(lesson.omit(user, ["password_hash"]), {"id": 7, "email": "a@x.com", "name": "Ann"})
        self.assertEqual(user, {"id": 7, "email": "a@x.com", "password_hash": "h", "name": "Ann"})
        self.assertIsNot(lesson.omit(user, []), user)

    def test_sort_by_multiple_fields_and_direction(self):
        users = [
            {"name": "cy", "age": 30},
            {"name": "ann", "age": 25},
            {"name": "bob", "age": 30},
            {"name": "dee", "age": 25},
        ]
        self.assertEqual([u["name"] for u in lesson.sort_by(users, "-age", "name")], ["bob", "cy", "ann", "dee"])
        self.assertEqual([u["name"] for u in lesson.sort_by(users, "age")], ["ann", "dee", "cy", "bob"])
        self.assertEqual(users[0]["name"], "cy")

    def test_sort_by_is_stable(self):
        rows = [{"k": 1, "i": n} for n in range(5)]
        self.assertEqual([r["i"] for r in lesson.sort_by(rows, "-k")], [0, 1, 2, 3, 4])


if __name__ == "__main__":
    unittest.main()
