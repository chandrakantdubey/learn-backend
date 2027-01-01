# An evaluation harness

LLM output is non-deterministic and "looks fine" is not a test. An **eval** is a set of cases with expected behavior, run against your system on every change, producing a pass rate you can track. Evals catch regressions when you change a prompt, a model, a retrieval setting or a tool. The harness is ordinary code: run cases, score them, compare runs, and gate a release.

## Your task

`runEvals(cases, system)` is async. `system(input)` returns (or resolves to) a string. Each case is `{ id, input, expect }` where `expect` is one of:

- `{ type: 'exact', value }`: output trimmed equals `value`.
- `{ type: 'contains', value }`: `value` (a string or an array that must **all** match) appears in the output, ignoring case.
- `{ type: 'regex', value }`: `new RegExp(value).test(output)`.
- `{ type: 'json', path, value }`: the output parses as JSON and the value at the dotted `path` (`a.b.0`) is deeply equal to `value`. Unparseable output or a missing path fails.

Return `{ total, passed, failed, passRate, results }`. `results` keeps the case order with `{ id, pass, output }`, plus `error` (the message) when `system` threw, which counts as a failure that does not stop the run. `passRate` is `passed / total`, or `0` for no cases. Run cases one at a time, in order. An unknown `expect.type` fails the case with `error: 'unknown expectation'`.

`compareRuns(baseline, current)` returns `{ regressions, fixes, added, removed }`, each an array of case ids: `regressions` passed before and fail now, `fixes` failed before and pass now, `added` are only in `current`, `removed` only in `baseline`. Order follows `current` (or `baseline` for `removed`).

`gate(current, baseline, { minPassRate = 0.9, maxRegressions = 0 } = {})` returns `{ ok, reasons }`. Add `` `pass rate ${current.passRate} is below ${minPassRate}` `` when the rate is lower, and `` `regressions: ${ids.join(', ')}` `` when there are more regressions than allowed. `ok` is true when there are no reasons. With no `baseline` (`null`) only the pass rate is checked.

## Run

```bash
npm run check -- 13.04
```

Background: [AI backends guide](../../../../guides/ai-backends.md), [testing and quality resources](../../../../docs/learning-resources/testing-and-quality.md).
