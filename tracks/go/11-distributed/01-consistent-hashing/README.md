# Consistent hashing

Sharding with `hash(key) % N` moves almost every key when `N` changes. A hash ring moves only about `1/N` of the keys when a node joins or leaves, which makes caches and sharded stores resizable.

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

- Hash nodes and keys onto the same circular space (`uint32`). A key belongs to the first node point at or after its position, wrapping at the end.
- Each node gets many **virtual nodes** (`name#0`, `name#1`, ...) so load spreads evenly.
- **Replication**: the owners of a key are the first `n` distinct nodes walking clockwise.

## Your task

`NewRing(vnodes int) *Ring` with:

- `AddNode(name)` and `RemoveNode(name)`: no-ops when redundant.
- `GetNode(key string) (string, bool)`: `false` when the ring is empty.
- `GetNodes(key string, n int) []string`: up to `n` distinct nodes, the first being `GetNode(key)`. Empty (non-nil) when the ring is empty.
- `Nodes() []string`: sorted node names.

Hash a string with the first 4 bytes of its SHA-1 read as a big-endian `uint32`. The point for virtual node `i` is the hash of `fmt.Sprintf("%s#%d", name, i)`. A key at position `p` belongs to the smallest point `>= p`, or the smallest point overall.

## Run

```bash
npm run go -- check 11.01
```

Background: [distributed systems guide](../../../../guides/distributed-systems.md), [JavaScript version](../../../node/11-distributed/01-consistent-hashing/README.md).
