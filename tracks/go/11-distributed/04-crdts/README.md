# CRDTs: counters, sets and registers

A conflict-free replicated data type (CRDT) lets replicas accept writes independently and still converge, with no coordination. The trick is a `Merge` that is **commutative, associative and idempotent**, so the order, grouping and repetition of merges do not matter.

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
- **OR-Set** (observed-remove set): every `Add` creates a unique tag. `Remove` deletes only the tags it has seen. A concurrent `Add` on another replica has a new tag and survives ("add wins").
- Merging must copy state, not share maps, or two replicas end up aliasing each other's data.

## Your task

- `NewGCounter(id string) *GCounter` with `Increment(n uint64)`, `Value() uint64`, `State() map[string]uint64` (a copy) and `Merge(other *GCounter)`.
- `NewPNCounter(id string) *PNCounter` with `Increment(n uint64)`, `Decrement(n uint64)`, `Value() int64`, `Merge(other *PNCounter)`.
- `NewLWWRegister[T any](id string, now func() int64) *LWWRegister[T]` with `Set(v T)`, `Get() (T, bool)` (false until set) and `Merge(other *LWWRegister[T])`.
- `NewORSet(id string) *ORSet` with `Add(item string)`, `Remove(item string)`, `Has(item string) bool`, `Values() []string` (sorted) and `Merge(other *ORSet)`. Tags are `fmt.Sprintf("%s:%d", id, counter)` with a per-replica counter.

## Run

```bash
npm run go -- check 11.04
```

Background: [Node.js version](../../../node/11-distributed/04-crdts/README.md), [distributed systems guide](../../../../guides/distributed-systems.md).
