# Logical clocks: Lamport and vector clocks

Wall clocks on different machines disagree, so timestamps cannot say which event came first. Logical clocks track causality instead.

## Concepts

- **Lamport clock**: one integer per process. Increment on local events and sends. On receive set it to `max(local, received) + 1`. If A happened before B then `L(A) < L(B)`, but not the reverse.
- **Vector clock**: one counter per process, as a map. Increment your own entry on local events and sends. On receive take the element-wise max, then increment your own entry.
- Vector `a` is **before** `b` if every entry of `a` is `<=` the matching entry of `b` and they differ. If neither is before the other and they differ, the events are **concurrent**: a conflict a database must resolve. Missing entries count as 0.

## Your task

- `Lamport` (zero value ready to use) with `Tick() int`, `Send() int` (both increment and return the new time), `Receive(remote int) int` and `Time() int`.
- `NewVector(id string) *Vector` with `Tick()`, `Send() map[string]int` (increments own entry, returns a copy), `Receive(remote map[string]int)` (merge, then increment own entry) and `Snapshot() map[string]int` (a copy).
- `CompareVectors(a, b map[string]int) string` returns `"before"`, `"after"`, `"equal"` or `"concurrent"`.

## Run

```bash
npm run go -- check 11.03
```

Background: [JavaScript version](../../../node/11-distributed/03-logical-clocks/README.md), [distributed systems guide](../../../../guides/distributed-systems.md).
