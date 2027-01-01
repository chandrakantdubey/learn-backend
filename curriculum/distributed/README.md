# Distributed systems

Once data lives on more than one machine, you need tools for placing it, checking membership cheaply, ordering events without a shared clock, and merging concurrent updates. This module builds consistent hashing, Bloom filters, Lamport and vector clocks, and CRDTs.

## Ideas that hold in every language

- Consistent hashing moves only about `1/N` of the keys when a node joins or leaves. Virtual nodes spread the load.
- A Bloom filter answers "definitely not" or "probably yes" in fixed memory. It never has false negatives.
- Wall clocks disagree. Lamport clocks give an order consistent with causality. Vector clocks also detect concurrent events.
- CRDTs merge with a commutative, associative and idempotent function, so replicas converge without coordination.

*Figure: the four building blocks answer four questions: where does a key live, is a key possibly present, which event happened first, and how do two replicas combine their changes.*

```mermaid
flowchart TD
    Q1["where does key k live?"] --> A1["consistent hashing ring"]
    Q2["could key k be in this file?"] --> A2["Bloom filter: no or maybe"]
    Q3["did event a happen before b?"] --> A3["Lamport and vector clocks"]
    Q4["two replicas changed the same data"] --> A4["CRDT merge: converges in any order"]
```

## Where languages differ

Very little: the algorithms are the same. Go needs explicit `uint32` and `uint64` arithmetic for hashing, Python has arbitrary-precision integers, and JavaScript numbers are doubles, so each lesson states its integer rules.

## Lessons

<!-- generated:lessons -->
| Topic | Node.js | Python | Go |
|---|---|---|---|
| Consistent hashing | [11.01](../../tracks/node/11-distributed/01-consistent-hashing/README.md) | [11.01](../../tracks/python/11-distributed/01-consistent-hashing/README.md) | [11.01](../../tracks/go/11-distributed/01-consistent-hashing/README.md) |
| Bloom filter | [11.02](../../tracks/node/11-distributed/02-bloom-filter/README.md) | [11.02](../../tracks/python/11-distributed/02-bloom-filter/README.md) | [11.02](../../tracks/go/11-distributed/02-bloom-filter/README.md) |
| Logical clocks: Lamport and vector clocks | [11.03](../../tracks/node/11-distributed/03-logical-clocks/README.md) | [11.03](../../tracks/python/11-distributed/03-logical-clocks/README.md) | [11.03](../../tracks/go/11-distributed/03-logical-clocks/README.md) |
| CRDTs: counters, sets and registers | [11.04](../../tracks/node/11-distributed/04-crdts/README.md) | [11.04](../../tracks/python/11-distributed/04-crdts/README.md) | [11.04](../../tracks/go/11-distributed/04-crdts/README.md) |
<!-- /generated:lessons -->

## Go deeper

[Distributed systems guide](../../guides/distributed-systems.md), [distributed systems resources](../../docs/learning-resources/distributed-systems.md), [raft-consensus project](../../projects/raft-consensus/README.md).
