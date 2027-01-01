# Tests that catch bugs

A passing test suite proves little: a test that asserts nothing passes too. The real question is whether the suite fails when the code is wrong. **Mutation testing** answers it by planting small bugs (mutants) and checking that some test fails for each. A mutant that survives points at a missing test.

## What to test

- **Boundaries**: the value on each side of every `<`, `<=`, `>`. Off-by-one is the most common bug.
- **Rounding**: floor vs round only differs for some inputs, so choose inputs where they differ.
- **Error paths**: invalid input must return the right error (check it with `errors.Is`), not return something odd.
- **Invariants**: totals are never negative, a discount never exceeds the price.
- One behavior per test, and assert the full result, not just "it did not throw".

## The function under test

`ApplyDiscount(totalCents int, code string) (Result, error)` returns `Result{TotalCents, DiscountCents}`:

| code | rule |
|---|---|
| `SAVE10` | 10% off, discount rounded **down** to whole cents, only when `totalCents >= 1000` (otherwise no discount) |
| `FLAT5` | 500 cents off, never below a total of 0 |
| `FREE` | 100% off |
| anything else | returns `ErrUnknownCode` |

A negative `totalCents` returns `ErrNegativeTotal`.

## Your task

`exercise.go` has `Check(impl Discounter, a Asserter)`. Call `impl.ApplyDiscount(...)` and report every wrong result with `a.Errorf(...)`. The test runs your `Check` against the correct implementation (no `Errorf` calls allowed) and against 7 buggy mutants in `subject.go` (each must trigger at least one `Errorf`). The failure message lists the mutants that survived: read it as a list of missing checks.

`Asserter` is the subset of `testing.TB` you need, so a real `*testing.T` works too.

## Run

```bash
npm run go -- check 08.01
```

Background: [Node.js version](../../../node/08-testing/01-tests-that-catch-bugs/README.md), [testing, observability and operations](../../../../guides/testing-observability-operations.md).
