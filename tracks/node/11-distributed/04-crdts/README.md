# CRDTs: counters, sets and registers

A conflict-free replicated data type (CRDT) lets replicas accept writes independently and still converge, with no coordination. The trick is a `merge` function that is **commutative, associative and idempotent**, so merge order, grouping and repeats do not matter.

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

- **G-Counter** (grow-only): one counter per replica; value is the sum; merge is the per-replica max.
- **PN-Counter**: two G-Counters, one for increments and one for decrements; value is the difference.
- **LWW-Register**: holds `{ value, timestamp, replica }`; merge keeps the higher timestamp, ties broken by the larger replica id so every replica picks the same winner.
- **OR-Set** (observed-remove set): each `add` creates a unique tag. `remove` deletes only the tags it has observed. A concurrent add on another replica has a new tag and survives ("add wins").

## Your task

Each factory returns an object with `merge(other)` that mutates the receiver using the other's state (do not alias the other's internals), plus:

- `createGCounter(id)`: `increment(n = 1)`, `value`, `state` (plain object copy `{replica: count}`), `merge(other)` where `other` is another G-Counter object.
- `createPNCounter(id)`: `increment(n = 1)`, `decrement(n = 1)`, `value`, `merge(other)`.
- `createLWWRegister(id, now = Date.now)`: `set(value)` stamps with `now()` and `id`, `value`, `merge(other)`.
- `createORSet(id)`: `add(item)`, `remove(item)`, `has(item)`, `values` (array), `merge(other)`. Tags are `` `${id}:${counter}` `` with a per-replica counter. Internally keep `adds` (item to set of tags) and `removed` (set of tags); an item is present if it has any tag not in `removed`. Merge unions both.

## Run

```bash
npm run check -- 11.04
```

## Going deeper

[Distributed systems](../../../../guides/distributed-systems.md).
