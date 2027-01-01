import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

import json

ANSWERS = {"capital": "The capital of France is Paris.", "sum": " 4 ", "json": '{"user":{"tags":["a","b"],"age":30}}', "bad": "not json"}


def system(text):
    if text == "explode":
        raise RuntimeError("upstream 500")
    return ANSWERS[text]


def case(id, input, **expect):
    return {"id": id, "input": input, "expect": expect}


class RunTest(unittest.TestCase):
    def test_all_scorers(self):
        report = lesson.run_evals([
            case("exact", "sum", type="exact", value="4"),
            case("contains", "capital", type="contains", value="PARIS"),
            case("contains-all", "capital", type="contains", value=["france", "paris"]),
            case("contains-missing", "capital", type="contains", value=["paris", "berlin"]),
            case("regex", "sum", type="regex", value=r"^\s*\d\s*$"),
            case("json", "json", type="json", path="user.tags.1", value="b"),
            case("json-object", "json", type="json", path="user", value={"tags": ["a", "b"], "age": 30}),
            case("json-missing", "json", type="json", path="user.email", value="x"),
            case("json-invalid", "bad", type="json", path="a", value=1),
        ], system)
        self.assertEqual([(r["id"], r["passed"]) for r in report["results"]], [
            ("exact", True), ("contains", True), ("contains-all", True), ("contains-missing", False), ("regex", True),
            ("json", True), ("json-object", True), ("json-missing", False), ("json-invalid", False),
        ])
        self.assertEqual((report["total"], report["passed"], report["failed"]), (9, 6, 3))
        self.assertAlmostEqual(report["pass_rate"], 6 / 9)

    def test_errors_fail_the_case_but_not_the_run(self):
        report = lesson.run_evals([
            case("a", "explode", type="exact", value="x"),
            case("b", "sum", type="exact", value="4"),
            case("c", "sum", type="telepathy", value="4"),
        ], system)
        self.assertEqual(report["results"][0], {"id": "a", "passed": False, "output": "", "error": "upstream 500"})
        self.assertTrue(report["results"][1]["passed"])
        self.assertEqual((report["results"][2]["passed"], report["results"][2]["error"]), (False, "unknown expectation"))

    def test_order_and_empty(self):
        order = []

        def record(text):
            order.append(text)
            return text

        lesson.run_evals([case(f"c{n}", str(n), type="exact", value=str(n)) for n in (1, 2, 3)], record)
        self.assertEqual(order, ["1", "2", "3"])
        self.assertEqual(lesson.run_evals([], system), {"total": 0, "passed": 0, "failed": 0, "pass_rate": 0, "results": []})


def run(**spec):
    return {"results": [{"id": k, "passed": v} for k, v in spec.items()]}


class CompareTest(unittest.TestCase):
    def test_compare_runs(self):
        baseline = run(a=True, b=False, c=True, gone=True)
        current = run(a=False, b=True, c=True, fresh=False)
        self.assertEqual(lesson.compare_runs(baseline, current), {"regressions": ["a"], "fixes": ["b"], "added": ["fresh"], "removed": ["gone"]})

    def test_gate(self):
        baseline = {**run(a=True, b=True), "pass_rate": 1}
        worse = {**run(a=False, b=True), "pass_rate": 0.5}
        self.assertEqual(lesson.gate(worse, baseline), {"ok": False, "reasons": ["pass rate 0.5 is below 0.9", "regressions: a"]})
        self.assertEqual(lesson.gate(worse, baseline, min_pass_rate=0.5, max_regressions=1), {"ok": True, "reasons": []})
        self.assertEqual(lesson.gate(worse, None, min_pass_rate=0.4), {"ok": True, "reasons": []})
        self.assertEqual(lesson.gate({**run(a=True), "pass_rate": 1}, baseline), {"ok": True, "reasons": []})


if __name__ == "__main__":
    unittest.main()
