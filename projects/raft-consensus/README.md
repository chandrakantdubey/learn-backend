# Raft consensus

Implement a Raft node: the algorithm behind etcd, Consul and many replicated databases. A cluster of nodes elects one leader, the leader replicates a log of commands to the others, and an entry counts as committed once a majority stores it. Committed entries are never lost, even when the leader crashes or the network splits.

You write one node. The tests build a simulated cluster, drive time and message delivery by hand, and inject crashes and partitions. Nothing uses real sockets or timers, so runs are deterministic and fast.

## Background

Every node is in one of three states.

| State | Behavior |
|---|---|
| follower | passive. Accepts entries from the leader and votes. Becomes a candidate if it hears nothing for an election timeout |
| candidate | increments its term, votes for itself, asks the others for votes. Wins with a majority |
| leader | sends heartbeats and log entries to every follower, commits entries stored on a majority |

**Terms** are a logical clock. A term has at most one leader. Any message carrying a higher term makes the receiver adopt that term and become a follower. A message with a lower term is rejected.

**Election.**

- A node grants a vote if the request's term is current, it has not voted for someone else in this term, and the candidate's log is at least as up to date as its own: higher last log term, or equal last log term and an index at least as large. This rule keeps committed entries from being lost.
- Election timeouts are random within a range. Randomness breaks ties, so split votes resolve.
- Receiving a valid heartbeat or granting a vote resets the election timer.

**Replication.** `appendEntries` carries `prevLogIndex` and `prevLogTerm`, the entry just before the new ones. A follower accepts only if its log has an entry at that index with that term. If not, it rejects and the leader walks `nextIndex` for that follower back by one and retries. When accepted, the follower deletes any existing entries that conflict (same index, different term) and appends the rest. The leader tracks `matchIndex` per follower and advances `commitIndex` to the highest index stored on a majority.

**The commit rule.** A leader only commits entries from its **own term** by counting replicas. Older entries commit indirectly when a later entry of the current term does. Without this rule, an entry that looks replicated on a majority can still be overwritten after a crash. (The original paper walks through the failing scenario in figure 8.) This implementation does not append a no-op entry on election, so entries from earlier terms commit once the new leader accepts its first proposal.

**Persistence.** `currentTerm`, `votedFor` and `log` must be saved **before** any message that depends on them leaves the node. If a node forgets its vote after a restart it can vote twice in one term and elect two leaders.

Log indexes start at 1. Index 0 means "before the first entry" with term 0.

*Figure: every node is a follower, a candidate or the leader. Terms only go up, and seeing a higher term always turns a node back into a follower.*

```mermaid
stateDiagram-v2
    [*] --> Follower
    Follower --> Candidate: election timeout
    Candidate --> Candidate: split vote, new timeout
    Candidate --> Leader: votes from a majority
    Candidate --> Follower: higher term or a leader's heartbeat
    Leader --> Follower: higher term seen
```

## What to build

Node.js: edit `node/starter/index.mjs` (`npm run project -- raft-consensus`) and export:

```js
createNode({ id, peers, send, storage, random, electionTimeoutMs, heartbeatMs, apply }) -> node
```

| Option | Meaning |
|---|---|
| `id` | this node's id (string) |
| `peers` | ids of the **other** nodes. The cluster size is `peers.length + 1` |
| `send(to, message)` | deliver a message to a peer. May lose or reorder it. The message must be a plain JSON-compatible object. You choose its shape |
| `storage` | `{ load(), save(state) }`. `load()` returns the last saved state or `undefined`. `save` is synchronous |
| `random` | function returning a number in `[0, 1)` for election timeouts. Defaults to `Math.random` |
| `electionTimeoutMs` | `[min, max]`, default `[150, 300]`. Pick a fresh random timeout in this range every time the timer resets |
| `heartbeatMs` | leader heartbeat interval, default `50` |
| `apply(command, index)` | called once per committed entry, in log order, as soon as the entry commits. Not called again for the same index while this node object lives |

The returned node has:

| Member | Meaning |
|---|---|
| `tick(ms)` | advance this node's clock by `ms`. Followers and candidates count toward an election. The leader counts toward the next heartbeat |
| `receive(from, message)` | handle a message that a peer sent with `send` |
| `propose(command)` | on the leader, append the command to the log, persist, start replication, and return `{ ok: true, index, term }`. On any other node return `{ ok: false, leaderId }` where `leaderId` is the last known leader or `null` |
| `id`, `state`, `term`, `votedFor`, `leaderId`, `commitIndex` | read-only. `state` is `'follower'`, `'candidate'` or `'leader'`. `votedFor` is a node id or `null`. A new node starts as a follower in term 0 |
| `log` | copy of the log as an array of `{ term, command }`, where entry `i` has index `i + 1` |

**Persisted shape.** `storage.save` receives `{ currentTerm, votedFor, log }`, where `log` is the same array as above. The tests read it back and check that what you saved matches what the node reports at the moment each message is sent.

**Ticks and delivery.** Several messages can be sent from inside `tick`, `receive` or `propose`. Do not rely on `send` being asynchronous or synchronous. A one-node cluster must elect itself on timeout and commit without any messages.

*Figure: the leader appends a command to its log and replicates it. Once a majority stores it, the entry is committed and every node applies it in log order.*

```mermaid
sequenceDiagram
    participant C as Client
    participant L as Leader (term 4)
    participant F1 as Follower 1
    participant F2 as Follower 2
    C->>L: propose set x=1
    L->>L: append at index 7, term 4
    L->>F1: appendEntries(prev 6, entries [7])
    L->>F2: appendEntries(prev 6, entries [7])
    F1-->>L: success, matchIndex 7
    Note over L: 2 of 3 store index 7: commit
    L->>L: commitIndex = 7, apply x=1
    L->>F1: heartbeat, leaderCommit 7
    L->>F2: heartbeat, leaderCommit 7
```

## Tips

- Write a `stepDown(term)` helper: if `term > currentTerm`, adopt it, clear `votedFor`, persist, become follower. Call it first when handling any message.
- Reset the election timer on granting a vote and on any valid `appendEntries`, but not on a rejected one from a stale term.
- Decide the majority once: `Math.floor((peers.length + 1) / 2) + 1`.
- A leader's `matchIndex` for itself is its log length. Count yourself when checking majorities.
- Compare terms by value, not by position. A stale reply for an old term must be ignored.
- Send replies from the persistent state after the update, never before saving.
- Clone anything you hand to `send`, `apply` or return from `log`, so the test cannot mutate your internals and you cannot mutate theirs.

## Run

```bash
npm run project -- raft-consensus              # your starter
npm run project -- raft-consensus --reference  # the reference solution
```

## Stretch goals

- Append a no-op entry when elected so earlier entries commit immediately.
- Speed up catch-up: have the follower return the conflicting term and its first index so the leader skips back a whole term at a time.
- Snapshots and log compaction: let a node discard committed entries and send a snapshot to a follower that is too far behind.
- Membership changes: add and remove a node safely (single-server changes or joint consensus).
- Linearizable reads: implement the read index or lease reads so a leader cannot serve stale data after being deposed.
- Run the node over real TCP with the [kv-store](../kv-store/README.md) as the state machine.

## Further reading

- [In Search of an Understandable Consensus Algorithm](https://raft.github.io/raft.pdf) (the Raft paper) and the [Raft visualization](https://raft.github.io/).
- [Distributed systems guide](../../guides/distributed-systems.md) and [distributed systems resources](../../docs/learning-resources/distributed-systems.md).
- Related lessons: [logical clocks](../../tracks/node/11-distributed/03-logical-clocks), [CRDTs](../../tracks/node/11-distributed/04-crdts).
