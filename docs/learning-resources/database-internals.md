# Database and storage internals

What happens below the query: pages, B-trees, log-structured storage, write-ahead logs, buffer pools, MVCC and recovery. Knowing the machinery lets you predict why a workload is fast or slow and what a durability promise actually costs.

## What to learn, in order

1. Storage hierarchy: memory, SSD, disk; pages and blocks; sequential versus random I/O; `fsync` and what "durable" means.
2. Record and page layout: slotted pages, variable-length data, free space management.
3. B-trees and B+ trees: search, splits, why they fit disk; fill factor; write amplification.
4. Log-structured storage: memtable, SSTables, compaction, bloom filters, read, write and space amplification (LSM trees).
5. Write-ahead logging and crash recovery: redo and undo, checkpoints, torn writes, checksums.
6. Concurrency control: two-phase locking, MVCC and snapshots, isolation levels as implemented, vacuum and garbage collection.
7. Query execution: parsing, planning, cost models, join algorithms (nested loop, hash, merge), statistics.
8. Replication internals: physical versus logical replication, WAL shipping, consensus-based replication.

## Courses and books

- [CMU 15-445 Database Systems](https://15445.courses.cs.cmu.edu/): lectures, notes and the BusTub projects (the course site is slow to respond at times; [Andy Pavlo's page](https://www.cs.cmu.edu/~pavlo/) links the current offering); videos on the [CMU Database Group channel](https://www.youtube.com/@CMUDatabaseGroup).
- [BusTub](https://github.com/cmu-db/bustub): the teaching database engine behind the course projects.
- [Database Internals](https://www.databass.dev/) (Alex Petrov): storage engines and distributed systems in one book.
- [Designing Data-Intensive Applications](https://dataintensive.net/), chapters 3 (storage and retrieval) and 7 (transactions).
- [Architecture of a Database System](https://dsf.berkeley.edu/papers/fntdb07-architecture.pdf) (Hellerstein, Stonebraker, Hamilton): the whole stack in one survey paper. If the PDF host is down, use the [publisher page](https://www.emerald.com/ftdbs/article/1/2/141/1331441/Architecture-of-a-Database-System).
- [The Internals of PostgreSQL](https://www.interdb.jp/pg/): process model, storage, WAL, MVCC and vacuum.
- [Let's Build a Simple Database](https://cstack.github.io/db_tutorial/): a SQLite clone in C, step by step.

## Papers and design documents

- [Bitcask design paper](https://riak.com/assets/bitcask-intro.pdf): a log-structured key-value store in a few pages.
- [The Log-Structured Merge-Tree](https://www.cs.umb.edu/~poneil/lsmtree.pdf) (O'Neil et al.) and the [RocksDB wiki](https://github.com/facebook/rocksdb/wiki).
- [A Critique of ANSI SQL Isolation Levels](https://arxiv.org/abs/cs/0701157): why the standard's definitions were not enough.
- [SQLite architecture](https://www.sqlite.org/arch.html), [how SQLite achieves atomic commit](https://www.sqlite.org/atomiccommit.html) and [write-ahead logging](https://www.sqlite.org/wal.html).
- [Redis persistence](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/): RDB snapshots versus the append-only file, with the trade-offs stated.

## Videos

- [Database Storage I (CMU)](https://www.youtube.com/watch?v=1D81vXw2T_w).
- [Building software systems at Google and lessons learned](https://www.youtube.com/watch?v=modXC5IWTJI) (Jeff Dean, Stanford): storage and serving systems from Bigtable and Spanner's era.

## Practice in this repository

- Projects: [kv-store](../../projects/kv-store/README.md) (log, checksums, recovery, compaction), [mini-git](../../projects/mini-git/README.md) (content-addressable storage), [search-engine](../../projects/search-engine/README.md) (inverted index), [redis-server](../../projects/redis-server/README.md).
- Lessons: [06.07 indexes and EXPLAIN](../../tracks/node/06-databases/07-indexes-and-explain), [06.06 transactions](../../tracks/node/06-databases/06-transactions), [03.02 atomic file writes](../../tracks/node/03-node/02-files-and-atomic-writes).
