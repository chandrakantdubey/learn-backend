# Consistent hashing

Sharding with `hash(key) % N` moves almost every key when `N` changes. A consistent hash ring moves only about `1/N` of the keys when a node joins or leaves, which is what makes caches and sharded stores resizable.

<!-- diagram:11-distributed/01-consistent-hashing -->
*Figure: nodes and keys hash onto the same ring. A key belongs to the first node point clockwise from it. Each node owns many virtual points, so adding node D moves only the keys that now fall before D's points.*

```mermaid
flowchart LR
    K1(("key user:42")) -- "clockwise" --> A1["A#17"]
    K2(("key cart:9")) -- "clockwise" --> B3["B#3"]
    K3(("key order:5")) -- "clockwise" --> C8["C#8"]
    subgraph Ring["hash ring (0 .. 2^32 - 1)"]
        direction LR
        A1 --- B3 --- C8 --- A4["A#4"] --- B9["B#9"] --- C2["C#2"]
    end
    N["add node D: its points land between<br>existing points, about 1/N of keys move to D"] -.-> Ring
```
<!-- /diagram:11-distributed/01-consistent-hashing -->

## Concepts

- Hash both nodes and keys onto the same circular space (here: unsigned 32-bit integers). A key belongs to the first node point at or after the key's position, wrapping around at the end.
- One point per node gives uneven load. Each node gets many **virtual nodes** (`node#0`, `node#1`, ...) so the ring is split into many small arcs.
- **Replication**: the owners of a key are the first `n` distinct nodes walking clockwise. Skip virtual nodes that belong to a node already chosen.
- Lookup is a binary search over the sorted points.

## Your task

`createRing({ vnodes = 100 })` returns an object with:

- `addNode(name)` and `removeNode(name)`. Adding an existing node or removing an unknown one is a no-op.
- `getNode(key)`: the owning node, or `undefined` when the ring is empty.
- `getNodes(key, n)`: up to `n` distinct nodes in clockwise order, the first being `getNode(key)`.
- `nodes`: array of node names currently on the ring.

Hash with the first 4 bytes of `sha1(string)` read as an unsigned big-endian integer. The point for virtual node `i` of node `name` is the hash of `` `${name}#${i}` ``. A key at position `p` belongs to the point with the smallest value `>= p`, or the smallest point overall when none is.

## Run

```bash
npm run check -- 11.01
```

## Going deeper

[Distributed systems](../../../../guides/distributed-systems.md).
