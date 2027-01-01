# Logical clocks: Lamport and vector clocks

Wall clocks on different machines disagree, so "which event happened first?" cannot be answered by timestamps. Logical clocks track causality instead of time.

## Concepts

- **Lamport clock**: one integer per process. Increment on every local event and send. On receive, set it to `max(local, received) + 1`. If A happened before B then `L(A) < L(B)`, but the reverse does not hold: a smaller number does not prove causality.
- **Vector clock**: one counter per process, as a map. Increment your own entry on local events and sends. On receive, take the element-wise max of both vectors, then increment your own entry.
- Compare two vectors `a` and `b`: `a` **before** `b` if every entry of `a` is `<=` the matching entry of `b` and they are not equal. If neither is before the other and they differ, the events are **concurrent**: a conflict a database must resolve (last-write-wins, merge, or ask the user).
- Missing entries count as 0.

## Your task

Export:

- `createLamport()` returning `{ tick(), send(), receive(remote), time }`. `tick()` and `send()` increment and return the new time. `receive(remote)` applies the rule above and returns the new time.
- `createVector(id)` returning `{ tick(), send(), receive(remoteVector), snapshot() }`. `tick()` and `send()` increment own entry. `send()` returns a snapshot (plain object copy). `receive` merges and increments own entry. `snapshot()` returns a plain object copy.
- `compareVectors(a, b)` returning `'before'`, `'after'`, `'equal'` or `'concurrent'`.

## Run

```bash
npm run check -- 11.03
```

## Going deeper

[Distributed systems](../../../../guides/distributed-systems.md).
