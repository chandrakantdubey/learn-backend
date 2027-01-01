# Tests that catch bugs

A passing test suite proves little: a test that asserts nothing passes too. The real question is whether the suite fails when the code is wrong. **Mutation testing** answers it by planting small bugs (mutants) and checking that some test fails for each. A mutant that survives points at a missing test.

<!-- diagram:08-testing/01-tests-that-catch-bugs -->
*Figure: mutation testing runs your checks against the correct code, which must pass, and against planted bugs, each of which must make a check fail. A mutant that survives points at a missing test.*

```mermaid
flowchart LR
    C["your check()"] --> OK["correct implementation"]
    C --> M1["mutant: > instead of >="]
    C --> M2["mutant: round instead of floor"]
    C --> M3["mutant: unknown code ignored"]
    OK --> R1["must pass"]
    M1 --> R2["must fail: killed"]
    M2 --> R3["passes: survivor,<br>add a boundary input like 1006"]
    M3 --> R4["must fail: killed"]
```
<!-- /diagram:08-testing/01-tests-that-catch-bugs -->

## What to test

- **Boundaries**: the value on each side of every `<`, `<=`, `>`. Off-by-one is the most common bug.
- **Rounding**: floor vs round only differs for some inputs, so choose inputs where they differ.
- **Error paths**: invalid input must throw (assert the error type), not return something odd.
- **Invariants**: totals are never negative, a discount never exceeds the price.
- One behavior per test, and assert the full result, not just "it did not throw".

## The function under test

`applyDiscount(totalCents, code)` returns `{ totalCents, discountCents }`:

| code | rule |
|---|---|
| `SAVE10` | 10% off, discount rounded **down** to whole cents, only when `totalCents >= 1000` (otherwise no discount) |
| `FLAT5` | 500 cents off, never below a total of 0 |
| `FREE` | 100% off |
| anything else | throws `Error` (message `unknown code`) |

`totalCents` must be a non-negative integer, otherwise `RangeError`.

## Your task

`exercise.mjs` exports `check(impl, assert)`. Call `impl.applyDiscount(...)` and use `assert` (`node:assert/strict`) to pin the behavior down. The test runs your `check` against the correct implementation (it must pass) and against 7 buggy mutants (each must make `check` throw). The failure message names the mutants that survived, so read it as a list of missing tests.

## Run

```bash
npm run check -- 08.01
```

## Going deeper

[Testing, observability and operations](../../../../guides/testing-observability-operations.md).
