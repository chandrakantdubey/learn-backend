# Distributed systems

Practice: lessons [11](../curriculum/distributed/README.md), [09](../curriculum/reliability/README.md). Further reading: [Distributed systems resources](../docs/learning-resources/distributed-systems.md).

## What changes when there is more than one machine

- Any call can fail, be slow, or succeed without you learning about it. A timeout means "unknown", not "failed".
- Messages can be duplicated, delayed, or reordered. Design operations to be idempotent ([lesson 05.04](../tracks/node/05-api-design/04-idempotency)).
- Clocks disagree. Use logical clocks for ordering ([lesson 11.03](../tracks/node/11-distributed/03-logical-clocks)) and wall clocks only for human-facing times and coarse expiry.
- Partial failure is the normal case: some replicas are up, some are not, and you cannot tell a dead node from a slow one.

## Consistency and availability

- During a network partition a system must choose: refuse some requests (consistency) or answer from possibly stale data (availability). This is the CAP result. Without a partition the trade-off is latency versus consistency (PACELC).
- **Linearizable**: operations appear to take effect at one instant between call and return. Needs coordination, costs latency.
- **Eventual**: replicas converge if writes stop. Cheap, but readers can see stale or reordered data.
- In between: read-your-writes, monotonic reads, causal consistency. Often enough for user-facing features, and cheaper than linearizability.

*Figure: with a timeout, the caller cannot tell these three outcomes apart, which is why retries must be safe to repeat.*

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server
    C->>S: request 1
    Note over C,S: lost on the way: never ran
    C->>S: request 2
    S->>S: runs
    Note over C,S: reply lost: ran, client thinks it failed
    C->>S: request 3
    S->>S: still running after the timeout
    Note over C: all three look like a timeout
```

## Replication

- **Single leader**: all writes go through one node, followers copy its log. Simple. Failover must avoid two leaders (split brain), usually with a lease or a consensus protocol.
- **Multi-leader / leaderless**: accept writes in many places and resolve conflicts with last-write-wins, vector clocks ([11.03](../tracks/node/11-distributed/03-logical-clocks)) or CRDTs ([11.04](../tracks/node/11-distributed/04-crdts)). Leaderless stores use quorums: with `N` replicas, write to `W` and read from `R` where `R + W > N` so every read set overlaps the latest write set.
- Asynchronous replication loses acknowledged writes if the leader dies. Synchronous replication blocks when a follower is down. Semi-synchronous (one synchronous follower) is the common compromise.

*Figure: with N = 3 replicas, writing to 2 and reading from 2 guarantees that every read set overlaps the latest write set.*

```mermaid
flowchart LR
    W["write v2<br>W = 2"] --> R1[("replica 1: v2")]
    W --> R2[("replica 2: v2")]
    R3[("replica 3: v1")]
    RD["read<br>R = 2"] --> R2
    RD --> R3
    RD --> RES["newest of (v2, v1) = v2<br>R + W > N"]
```

## Partitioning

- Range partitioning keeps scans cheap but creates hot ranges (timestamps, sequential ids).
- Hash partitioning spreads load evenly but destroys ordering. Use consistent hashing ([11.01](../tracks/node/11-distributed/01-consistent-hashing)) so adding a node moves about `1/N` of the keys.
- Hot keys need their own treatment: split a key into sub-keys, cache in front, or add a randomized suffix and merge on read.
- Cross-partition transactions need two-phase commit or a saga. Prefer a data model that keeps related rows on one partition.

## Consensus

Consensus makes several nodes agree on a value (a leader, the next log entry) despite crashes, as long as a majority is alive. Raft and Paxos do this. Use an existing implementation (etcd, ZooKeeper, a managed lock service) instead of writing your own, and keep it to small, critical state: leader election, configuration, locks with fencing tokens.

- Majority quorum of `2f + 1` nodes tolerates `f` failures.
- A lock without a **fencing token** is unsafe: a paused client can wake up after its lease expired and write. The storage layer must reject writes with an older token.

*Figure: a lock without a fencing token is unsafe: a client that paused past its lease writes after another client took over. The storage layer rejects the older token.*

```mermaid
sequenceDiagram
    participant A as Client A
    participant L as Lock service
    participant B as Client B
    participant S as Storage
    A->>L: acquire
    L-->>A: lease, token 33
    Note over A: long GC pause, lease expires
    B->>L: acquire
    L-->>B: lease, token 34
    B->>S: write, token 34
    A->>S: write, token 33
    S-->>A: rejected: token 33 < 34
```

## Probabilistic and mergeable structures

- Bloom filters ([11.02](../tracks/node/11-distributed/02-bloom-filter)) avoid lookups for absent keys.
- CRDTs merge without coordination, at the cost of restricted data types.
- Merkle trees compare large replicas by exchanging hashes, so anti-entropy transfers only the differing ranges.

## Checklist for a design

1. What happens if this call times out after the server did the work?
2. What happens if two nodes both believe they are the leader?
3. What is the maximum staleness a reader can see, and is that acceptable?
4. How does a new or recovering replica catch up?
5. What is the partition key, and what is the hottest key?
