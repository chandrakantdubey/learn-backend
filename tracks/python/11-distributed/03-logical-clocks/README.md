# Logical clocks: Lamport and vector clocks

Wall clocks on different machines disagree, so timestamps cannot say which event came first. Logical clocks track causality instead.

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

- **Lamport clock**: one integer per process. Increment on local events and sends. On receive set it to `max(local, received) + 1`. If A happened before B then `L(A) < L(B)`, but not the reverse.
- **Vector clock**: one counter per process, as a dict. Increment your own entry on local events and sends. On receive take the element-wise max, then increment your own entry.
- Vector `a` is **before** `b` if every entry of `a` is `<=` the matching entry of `b` and they differ. If neither is before the other and they differ, the events are **concurrent**: a conflict a database must resolve. Missing entries count as 0.

## Your task

- `Lamport()` with `tick()`, `send()` (both increment and return the new time), `receive(remote)` (returns the new time) and `time`.
- `Vector(id)` with `tick()`, `send()` (increments own entry, returns a copy of the vector), `receive(remote)` (merge then increment own entry) and `snapshot()` (a copy).
- `compare_vectors(a, b)` returns `"before"`, `"after"`, `"equal"` or `"concurrent"`.

## Run

```bash
npm run py -- check 11.03
```

Background: [JavaScript version](../../../node/11-distributed/03-logical-clocks/README.md), [distributed systems guide](../../../../guides/distributed-systems.md).
