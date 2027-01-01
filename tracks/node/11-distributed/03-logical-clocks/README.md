# Logical clocks: Lamport and vector clocks

Wall clocks on different machines disagree, so "which event happened first?" cannot be answered by timestamps. Logical clocks track causality instead of time.

<!-- diagram:11-distributed/03-logical-clocks -->
*Figure: vector clocks travel with messages. A receive takes the element-wise maximum and then increments its own entry, so causally related events compare as before or after, and independent ones compare as concurrent.*

```mermaid
sequenceDiagram
    participant A
    participant B
    participant C
    A->>A: tick: {a:1}
    A->>B: send {a:2}
    B->>B: receive: max then tick = {a:2, b:1}
    C->>C: tick: {c:1}
    Note over B,C: {a:2, b:1} vs {c:1}: concurrent
    B->>C: send {a:2, b:2}
    C->>C: receive = {a:2, b:2, c:2}
    Note over A,C: {a:2} is before {a:2, b:2, c:2}
```
<!-- /diagram:11-distributed/03-logical-clocks -->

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
