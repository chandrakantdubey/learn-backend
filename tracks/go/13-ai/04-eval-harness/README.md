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

## Types (given)

```go
type Expect struct {
	Type  string // "exact", "contains", "regex", "json"
	Value any    // string, []string for contains-all, or any JSON value for "json"
	Path  string // dotted path for "json"
}
type Case struct{ ID, Input string; Expect Expect }
type CaseResult struct {
	ID     string
	Pass   bool
	Output string
	Error  string
}
type Report struct {
	Total, Passed, Failed int
	PassRate              float64
	Results               []CaseResult
}
type Comparison struct{ Regressions, Fixes, Added, Removed []string }
```

## Your task

`RunEvals(cases []Case, system func(string) (string, error)) Report` runs the cases one at a time, in order:

- `exact`: output with surrounding whitespace trimmed equals `Value.(string)`.
- `contains`: `Value` (a `string`, or a `[]string` that must **all** match) appears in the output, ignoring case.
- `regex`: `regexp.MatchString(Value.(string), output)` is true.
- `json`: the output parses as JSON and the value at the dotted `Path` (object keys and array indexes, like `user.tags.1`) is `reflect.DeepEqual` to `Value` (JSON numbers decode as `float64`). Bad JSON or a missing path fails.
- An error from `system` fails the case with `Error` set to the message and does not stop the run. An unknown `Type` fails the case with `Error: "unknown expectation"`.
- `PassRate` is `Passed / Total`, or `0` with no cases. `Results` is never nil.

`CompareRuns(baseline, current Report) Comparison` lists case ids: `Regressions` passed before and fail now, `Fixes` failed before and pass now, `Added` only in `current`, `Removed` only in `baseline`. Order follows `current` (`baseline` for `Removed`). All four slices are non-nil.

`Gate(current Report, baseline *Report, minPassRate float64, maxRegressions int) (bool, []string)` returns `ok` and reasons. Add `fmt.Sprintf("pass rate %v is below %v", current.PassRate, minPassRate)` when the rate is lower, and `"regressions: " + strings.Join(ids, ", ")` when there are more regressions than allowed. With a `nil` baseline only the pass rate is checked. `reasons` is non-nil.

## Run

```bash
npm run go -- check 13.04
```

Background: [JavaScript version](../../../node/13-ai/04-eval-harness/README.md), [AI backends guide](../../../../guides/ai-backends.md).
