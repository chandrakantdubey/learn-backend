# Consistent hashing

Sharding with `hash(key) % N` moves almost every key when `N` changes. A hash ring moves only about `1/N` of the keys when a node joins or leaves, which makes caches and sharded stores resizable.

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
