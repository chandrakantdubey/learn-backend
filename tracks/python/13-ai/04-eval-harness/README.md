# An evaluation harness

LLM output is non-deterministic and "looks fine" is not a test. An **eval** is a set of cases with expected behavior, run against your system on every change, producing a pass rate you can track. Evals catch regressions when you change a prompt, a model, a retrieval setting or a tool. The harness is ordinary code: run cases, score them, compare runs, and gate a release.

<!-- diagram:13-ai/04-eval-harness -->
*Figure: every change to a prompt, model or retrieval setting runs the eval set. The run is compared with the baseline, and the release is blocked when the pass rate drops or a case that used to pass now fails.*

```mermaid
flowchart LR
    CH["prompt, model or<br>retrieval change"] --> RUN["run every eval case<br>exact, contains, regex, json scorers"]
    RUN --> REP["report: pass rate<br>and per-case results"]
    BASE[("baseline report")] --> CMP["compare: regressions,<br>fixes, added, removed"]
    REP --> CMP
    CMP --> G{"pass rate >= minimum<br>and regressions <= allowed?"}
    G -- "yes" --> SHIP["ship, new baseline"]
    G -- "no" --> BLOCK["block the release"]
```
<!-- /diagram:13-ai/04-eval-harness -->

## Your task

`run_evals(cases, system)`: `system(input)` returns a string. Each case is `{"id", "input", "expect"}` where `expect` is one of:

- `{"type": "exact", "value": v}`: output stripped equals `v`.
- `{"type": "contains", "value": v}`: `v` (a string, or a list that must **all** match) appears in the output, ignoring case.
- `{"type": "regex", "value": pattern}`: `re.search(pattern, output)` matches.
- `{"type": "json", "path": "a.b.0", "value": v}`: the output parses as JSON and the value at the dotted path (dict keys, list indexes) equals `v`. Bad JSON or a missing path fails.

Return `{"total", "passed", "failed", "pass_rate", "results"}`. `results` keeps case order with `{"id", "passed", "output"}` plus `"error"` (the message) when `system` raised, which fails that case and does not stop the run. `pass_rate` is `passed / total`, or `0` for no cases. Run cases one at a time in order. An unknown `expect.type` fails the case with `"error": "unknown expectation"`.

`compare_runs(baseline, current)` returns `{"regressions", "fixes", "added", "removed"}` (lists of case ids): `regressions` passed before and fail now, `fixes` failed before and pass now, `added` are only in `current`, `removed` only in `baseline`. Order follows `current` (`baseline` for `removed`).

`gate(current, baseline, min_pass_rate=0.9, max_regressions=0)` returns `{"ok", "reasons"}`. Add `f"pass rate {current['pass_rate']} is below {min_pass_rate}"` when the rate is lower, and `"regressions: " + ", ".join(ids)` when there are more regressions than allowed. With `baseline=None` only the pass rate is checked.

## Run

```bash
npm run py -- check 13.04
```

Background: [JavaScript version](../../../node/13-ai/04-eval-harness/README.md), [AI backends guide](../../../../guides/ai-backends.md).
