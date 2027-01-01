# Testing

A test suite is only useful if it fails when the code is wrong. This module trains that instinct with mutation testing (write checks that catch planted bugs) and shows how dependency injection and fakes let you test failure paths: a payment that fails after inventory was reserved, a mail server that times out.

## Ideas that hold in every language

- Test boundaries, rounding, error paths and invariants. Assert the whole result.
- Inject everything non-deterministic or external: clocks, randomness, ids, network clients.
- Prefer fakes with real simple behavior over mocks that assert call sequences.
- Workflows that span systems need compensation (the saga pattern) and need tests for each failure point.
- Tests must be fast and deterministic. No real sleeps, no real network, no shared state between tests.

*Figure: the code under test receives its clock, ids and external services as parameters. Tests pass fakes that they control, so both the success path and every failure path can be exercised without a network.*

```mermaid
flowchart LR
    T["test"] --> F1["fake payments<br>can be told to fail"]
    T --> F2["fake inventory<br>in-memory stock"]
    T --> F3["fixed clock and ids"]
    F1 --> SUT["code under test<br>dependencies injected"]
    F2 --> SUT
    F3 --> SUT
    SUT --> A["assert outcomes:<br>state of the fakes, result, errors"]
```

## Where languages differ

Node.js uses `node:test`, Python uses `unittest`, Go uses `testing` with table-driven tests and the race detector. Rounding differs: Python's `round()` rounds halves to even, which changes which test inputs expose a rounding bug.

## Lessons

<!-- generated:lessons -->
| Topic | Node.js | Python | Go |
|---|---|---|---|
| Tests that catch bugs | [08.01](../../tracks/node/08-testing/01-tests-that-catch-bugs/README.md) | [08.01](../../tracks/python/08-testing/01-tests-that-catch-bugs/README.md) | [08.01](../../tracks/go/08-testing/01-tests-that-catch-bugs/README.md) |
| Dependency injection, fakes and compensation | [08.02](../../tracks/node/08-testing/02-fakes-and-compensation/README.md) | [08.02](../../tracks/python/08-testing/02-fakes-and-compensation/README.md) | [08.02](../../tracks/go/08-testing/02-fakes-and-compensation/README.md) |
<!-- /generated:lessons -->

## Go deeper

[Testing, observability and operations](../../guides/testing-observability-operations.md), [testing and quality resources](../../docs/learning-resources/testing-and-quality.md).
