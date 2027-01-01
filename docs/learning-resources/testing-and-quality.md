# Testing and quality

Tests are how you change code without fear. The goal is not coverage but confidence: the tests that fail when behavior breaks, and stay quiet when you refactor.

## What to learn, in order

1. Unit tests: arrange, act, assert; one behavior per test; testing through the public interface.
2. Test doubles: fakes, stubs, spies, mocks, and why fakes usually age better than mocks.
3. Determinism: injecting clocks, randomness, ids and sleeps; avoiding sleeps in tests.
4. Integration tests: real HTTP servers on random ports, real databases, containers, cleanup that survives failure.
5. Contract tests: consumer-driven contracts, schema checks, golden files.
6. Property-based testing and fuzzing: generate inputs, state invariants, shrink failures.
7. Mutation testing: measure whether your tests detect injected bugs.
8. Failure testing: fault injection, chaos experiments, deterministic simulation, Jepsen-style checking.
9. Load and soak testing: realistic workloads, open versus closed loop, observing saturation.
10. Test strategy: the test pyramid and its alternatives, flaky test management, CI speed.

## Guides and articles

- [The Practical Test Pyramid](https://martinfowler.com/articles/practical-test-pyramid.html) (Ham Vocke, on martinfowler.com).
- [Mocks Aren't Stubs](https://martinfowler.com/articles/mocksArentStubs.html) and [Test Double](https://martinfowler.com/bliki/TestDouble.html) (Martin Fowler).
- [The Testing Trophy and testing classifications](https://kentcdodds.com/blog/the-testing-trophy-and-testing-classifications) (Kent C. Dodds).
- [Google Testing Blog](https://testing.googleblog.com/).
- [Software Engineering at Google](https://abseil.io/resources/swe-book) (free online): the chapters on unit testing, test doubles, larger tests and flaky tests.
- [Node.js test runner documentation](https://nodejs.org/api/test.html).

## Tools

- [fast-check](https://fast-check.dev/): property-based testing for JavaScript.
- [StrykerJS](https://stryker-mutator.io/docs/): mutation testing.
- [Testcontainers](https://testcontainers.com/): throwaway real databases and brokers for integration tests.
- [Pact](https://docs.pact.io/): consumer-driven contract testing.
- [k6](https://grafana.com/docs/k6/latest/) and [autocannon](https://github.com/mcollina/autocannon): load generation.
- [Maelstrom](https://github.com/jepsen-io/maelstrom) and [Jepsen](https://jepsen.io/): test distributed systems against their claimed guarantees.

## Failure and resilience testing

- [Principles of Chaos Engineering](https://principlesofchaos.org/).
- [Jepsen analyses](https://jepsen.io/analyses): how real databases fail their own documentation.
- [TigerBeetle blog](https://tigerbeetle.com/blog/): deterministic simulation testing of a financial database.

## Practice in this repository

- Lessons: [08.01 tests that catch bugs (mutation-style)](../../tracks/node/08-testing/01-tests-that-catch-bugs), [08.02 fakes and compensation](../../tracks/node/08-testing/02-fakes-and-compensation), and the injected clocks used in [module 09](../../curriculum/reliability/README.md).
- Projects: every project ships an acceptance suite worth reading: [order-book](../../projects/order-book/node/test/acceptance.test.mjs) (random-trading invariants), [multiplayer-game](../../projects/multiplayer-game/node/test/acceptance.test.mjs) (determinism), [dns-server](../../projects/dns-server/node/test/acceptance.test.mjs) (hostile inputs, real resolver).
- Guide: [testing, observability and operations](../../guides/testing-observability-operations.md).
