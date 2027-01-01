# Distributed systems

Once state or work spans more than one machine, you inherit partial failure, unreliable networks and the absence of a shared clock. This topic is the vocabulary and the algorithms for coping: replication, consistency models, consensus, and the trade-offs between them.

## What to learn, in order

1. The fundamentals: network failures, latency, clocks that disagree, "exactly once" as a myth, idempotency.
2. Time and ordering: physical clocks, Lamport and vector clocks, happens-before, hybrid logical clocks.
3. Replication: leader-follower, multi-leader, leaderless; replication lag; read-your-writes and monotonic reads.
4. Consistency models: linearizability, sequential, causal, eventual; serializability versus snapshot isolation; the CAP and PACELC trade-offs read critically.
5. Partitioning: hash and range partitioning, consistent hashing, rebalancing, hot keys, secondary indexes.
6. Consensus: Paxos and Raft, leader election, log replication, membership change, what a majority buys you.
7. Distributed transactions: two-phase commit and its blocking, sagas, outbox, deterministic databases.
8. Convergence without coordination: CRDTs, anti-entropy, Merkle trees, gossip, quorum reads and writes.
9. Verification: model checking with TLA+, Jepsen-style testing, deterministic simulation.

## Courses

- [Martin Kleppmann: Distributed Systems lecture series](https://www.youtube.com/playlist?list=PLeKd45zvjcDFUEv_ohr_HdUFe97RItdiB) (Cambridge) with lecture notes on the course page.
- [MIT 6.824 Distributed Systems](https://www.youtube.com/playlist?list=PLrw6a1wE39_tb2fErI4-WkMbsvGQk9_UB) lectures and [course site](https://pdos.csail.mit.edu/6.824/): papers, labs including a Raft implementation.
- [Gossip Glomers](https://fly.io/dist-sys/): distributed systems challenges on the Maelstrom simulator.
- [Learn TLA+](https://learntla.com/) and [Leslie Lamport's TLA+ video course](https://lamport.azurewebsites.net/video/videos.html).

## Books and long reads

- [Designing Data-Intensive Applications](https://dataintensive.net/), part II (distributed data) and part III.
- [Distributed systems for fun and profit](http://book.mixu.net/distsys/): a short, free tour.
- [Jepsen: consistency models](https://jepsen.io/consistency) and [Jepsen analyses](https://jepsen.io/analyses).
- [Life beyond distributed transactions](https://queue.acm.org/detail.cfm?id=3025012) (Pat Helland) and [Data on the outside versus data on the inside](https://www.cidrdb.org/cidr2005/papers/P12.pdf).
- [There is no now](https://queue.acm.org/detail.cfm?id=2745385) (Justin Sheehy): why simultaneity does not exist across machines.
- [You cannot have exactly-once delivery](https://bravenewgeek.com/you-cannot-have-exactly-once-delivery/).
- [CRDT.tech](https://crdt.tech/): papers, implementations and talks.

## Papers (all freely available)

- [Time, Clocks, and the Ordering of Events in a Distributed System](https://lamport.azurewebsites.net/pubs/time-clocks.pdf) (Lamport).
- [Paxos Made Simple](https://lamport.azurewebsites.net/pubs/paxos-simple.pdf) and [In Search of an Understandable Consensus Algorithm (Raft)](https://raft.github.io/raft.pdf).
- [Dynamo: Amazon's highly available key-value store](https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf).
- [Spanner: Google's globally distributed database](https://research.google/pubs/spanner-googles-globally-distributed-database/).
- [Papers We Love](https://paperswelove.org/): community reading groups and talk recordings.

## Visualizations and videos

- [Raft visualization (The Secret Lives of Data)](http://thesecretlivesofdata.com/raft/) and the [Raft site](https://raft.github.io/).
- [Raft consensus algorithm lecture](https://www.youtube.com/watch?v=YbZ3zDzDnrw) (Diego Ongaro).
- [CRDTs: the hard parts](https://www.youtube.com/watch?v=x7drE24geUw) and [CRDTs and the quest for distributed consistency](https://www.youtube.com/watch?v=B5NULPSiOGw) (Martin Kleppmann).
- [The Papers We Love channel](https://www.youtube.com/@PapersWeLove).

## Blogs

- [Marc Brooker](https://brooker.co.za/blog/) (AWS), [Murat Demirbas](http://muratbuffalo.blogspot.com/) (paper summaries), [Kyle Kingsbury (aphyr)](https://aphyr.com/), [Martin Kleppmann](https://martin.kleppmann.com/), [Dan Luu](https://danluu.com/).

## Practice in this repository

- Lessons: [module 11 (distributed systems building blocks)](../../curriculum/distributed/README.md): consistent hashing, Bloom filters, logical clocks, CRDTs, quorum replication, Merkle trees; [09.05 outbox and inbox](../../tracks/node/09-reliability/05-outbox-and-inbox).
- Lessons: [distributed systems practice](../../curriculum/distributed/README.md) (consistent hashing, Bloom filter, logical clocks, CRDTs). Project: [raft-consensus](../../projects/raft-consensus/README.md), with [kv-store](../../projects/kv-store/README.md) for the durability side.
- Guide: [distributed systems](../../guides/distributed-systems.md).
