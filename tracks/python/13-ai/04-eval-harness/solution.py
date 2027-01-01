import json
import re


def _score(expect, output):
    kind = expect.get("type") if isinstance(expect, dict) else None
    if kind == "exact":
        return output.strip() == expect["value"]
    if kind == "contains":
        needles = expect["value"] if isinstance(expect["value"], list) else [expect["value"]]
        return all(str(n).lower() in output.lower() for n in needles)
    if kind == "regex":
        return re.search(expect["value"], output) is not None
    if kind == "json":
        try:
            data = json.loads(output)
        except ValueError:
            return False
        for key in str(expect["path"]).split("."):
            if isinstance(data, dict) and key in data:
                data = data[key]
            elif isinstance(data, list) and key.isdigit() and int(key) < len(data):
                data = data[int(key)]
            else:
                return False
        return data == expect["value"]
    raise ValueError("unknown expectation")


def run_evals(cases, system):
    results = []
    for case in cases:
        try:
            output = str(system(case["input"]))
            results.append({"id": case["id"], "passed": _score(case["expect"], output), "output": output})
        except Exception as error:
            results.append({"id": case["id"], "passed": False, "output": "", "error": str(error)})
    passed = sum(1 for r in results if r["passed"])
    return {
        "total": len(results),
        "passed": passed,
        "failed": len(results) - passed,
        "pass_rate": passed / len(results) if results else 0,
        "results": results,
    }


def compare_runs(baseline, current):
    before = {r["id"]: r["passed"] for r in baseline["results"]}
    now = {r["id"]: r["passed"] for r in current["results"]}
    return {
        "regressions": [i for i, ok in now.items() if i in before and before[i] and not ok],
        "fixes": [i for i, ok in now.items() if i in before and not before[i] and ok],
        "added": [i for i in now if i not in before],
        "removed": [i for i in before if i not in now],
    }


def gate(current, baseline, min_pass_rate=0.9, max_regressions=0):
    reasons = []
    if current["pass_rate"] < min_pass_rate:
        reasons.append(f"pass rate {current['pass_rate']} is below {min_pass_rate}")
    if baseline is not None:
        regressions = compare_runs(baseline, current)["regressions"]
        if len(regressions) > max_regressions:
            reasons.append("regressions: " + ", ".join(regressions))
    return {"ok": not reasons, "reasons": reasons}
