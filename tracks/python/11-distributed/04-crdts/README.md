# CRDTs: counters, sets and registers

A conflict-free replicated data type (CRDT) lets replicas accept writes independently and still converge, with no coordination. The trick is a `merge` that is **commutative, associative and idempotent**, so the order, grouping and repetition of merges do not matter.

<!-- diagram:11-distributed/04-crdts -->
*Figure: in an OR-Set every add creates a unique tag and a remove deletes only the tags it has seen. A concurrent add on another replica carries a new tag, so after merging the item is still present.*

```mermaid
sequenceDiagram
    participant A as Replica A
    participant B as Replica B
    A->>A: add(x) tag a:1
    A->>B: merge: B now has x {a:1}
    B->>B: remove(x) removes tag a:1
    A->>A: add(x) again, tag a:2 (concurrent with the remove)
    A->>B: merge both ways
    B->>A: merge both ways
    Note over A,B: x has tag a:2, which no remove has seen: both replicas keep x
```
<!-- /diagram:11-distributed/04-crdts -->

## Concepts

- **G-Counter** (grow-only): one count per replica. The value is the sum. Merge takes the per-replica maximum.
- **PN-Counter**: two G-Counters, one for increments and one for decrements. The value is their difference.
- **LWW-Register**: holds a value, a timestamp and a replica id. Merge keeps the higher timestamp. Ties go to the larger replica id, so every replica picks the same winner.
- **OR-Set** (observed-remove set): every `add` creates a unique tag. `remove` deletes only the tags it has seen. A concurrent `add` on another replica has a new tag and survives ("add wins").

## Your task

Each class takes its replica id, and `merge(other)` updates the receiver from another replica of the same class without sharing mutable state with it.

- `GCounter(id)`: `increment(n=1)` (negative `n` raises `ValueError`), `value`, `state` (a copy of `{replica: count}`), `merge(other)`.
- `PNCounter(id)`: `increment(n=1)`, `decrement(n=1)`, `value`, `merge(other)`.
- `LWWRegister(id, now)`: `set(value)` stamps with `now()` and `id`. `value` (initially `None`), `merge(other)`.
- `ORSet(id)`: `add(item)`, `remove(item)`, `has(item)`, `values` (a set), `merge(other)`. Tags are `f"{id}:{counter}"` with a per-replica counter. Keep `adds` (item to set of tags) and `removed` (set of tags). An item is present if it has a tag that is not removed.

## Run

```bash
npm run py -- check 11.04
```

Background: [Node.js version](../../../node/11-distributed/04-crdts/README.md), [distributed systems guide](../../../../guides/distributed-systems.md).
