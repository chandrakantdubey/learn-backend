# Consistent hashing

Sharding with `hash(key) % N` moves almost every key when `N` changes. A hash ring moves only about `1/N` of the keys when a node joins or leaves, which makes caches and sharded stores resizable.

## Concepts

- Hash nodes and keys onto the same circular space (unsigned 32-bit integers). A key belongs to the first node point at or after its position, wrapping at the end.
- Each node gets many **virtual nodes** (`name#0`, `name#1`, ...) so load spreads evenly.
- **Replication**: the owners of a key are the first `n` distinct nodes walking clockwise.

## Your task

`Ring(vnodes=100)` with `add_node(name)`, `remove_node(name)` (both no-ops when redundant), `get_node(key)` (`None` when empty), `get_nodes(key, n)` (up to `n` distinct nodes, the first being `get_node(key)`), and `nodes` (a list).

Hash a string with the first 4 bytes of `sha1`, read as an unsigned big-endian integer. The point for virtual node `i` is the hash of `f"{name}#{i}"`. A key at position `p` belongs to the smallest point `>= p`, or the smallest point overall if none is.

## Run

```bash
npm run py -- check 11.01
```

Background: [distributed systems guide](../../../../guides/distributed-systems.md), [JavaScript version](../../../node/11-distributed/01-consistent-hashing/README.md).
