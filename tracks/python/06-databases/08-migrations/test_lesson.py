import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

M = lambda v: {"version": v, "name": f"m{v}", "sql": f"SQL {v}"}


class MigrateTest(unittest.TestCase):
    def setUp(self):
        self.executed, self.recorded = [], []

    def run_migrate(self, migrations, applied=()):
        return lesson.migrate(migrations, applied, self.executed.append, self.recorded.append)

    def test_applies_everything_in_version_order(self):
        self.assertEqual(self.run_migrate([M(3), M(1), M(2)]), [1, 2, 3])
        self.assertEqual(self.executed, ["SQL 1", "SQL 2", "SQL 3"])
        self.assertEqual(self.recorded, [1, 2, 3])

    def test_skips_applied(self):
        self.assertEqual(self.run_migrate([M(1), M(2), M(3)], applied=[1, 2]), [3])
        self.assertEqual(self.executed, ["SQL 3"])

    def test_nothing_to_do(self):
        self.assertEqual(self.run_migrate([M(1)], applied={1}), [])
        self.assertEqual(self.run_migrate([]), [])
        self.assertEqual(self.executed, [])

    def test_validation_happens_before_running_anything(self):
        for migrations, applied in [([M(1), M(1)], []), ([M(1)], [1, 9]), ([M(1), M(2), M(3)], [1, 3])]:
            with self.assertRaises(ValueError):
                self.run_migrate(migrations, applied)
        self.assertEqual((self.executed, self.recorded), ([], []))

    def test_failure_stops_and_does_not_record(self):
        def execute(sql):
            self.executed.append(sql)
            if sql == "SQL 2":
                raise RuntimeError("syntax error")

        with self.assertRaises(RuntimeError):
            lesson.migrate([M(1), M(2), M(3)], [], execute, self.recorded.append)
        self.assertEqual(self.executed, ["SQL 1", "SQL 2"])
        self.assertEqual(self.recorded, [1])

    def test_rerun_after_fix_continues_where_it_stopped(self):
        self.run_migrate([M(1), M(2)])
        self.executed.clear()
        self.assertEqual(self.run_migrate([M(1), M(2), M(3)], applied=self.recorded[:]), [3])


if __name__ == "__main__":
    unittest.main()
