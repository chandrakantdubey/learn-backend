# Storage engines

Practice: [lesson 03.02](../tracks/node/03-node/02-files-and-atomic-writes), [project kv-store](../projects/kv-store/README.md), [lesson 11.02](../tracks/node/11-distributed/02-bloom-filter). Further reading: [Database internals resources](../docs/learning-resources/database-internals.md).

## Two families

**B-tree** engines (PostgreSQL, MySQL/InnoDB, SQLite) keep sorted pages on disk and update them in place.

- Reads: a few page reads from root to leaf. Range scans follow leaf links.
- Writes: find the page, modify it, write it back. A **write-ahead log** (WAL) records the change first so a crash can be replayed. Random writes cause write amplification (a page rewritten for a small change).
- Strengths: predictable reads, mature transactions.

**LSM-tree** engines (RocksDB, LevelDB, Cassandra) buffer writes in memory and write sorted immutable files.

- Writes: append to a WAL, insert into a memtable, flush it as a sorted file (SSTable) when full. Sequential I/O, very fast.
- Reads: check the memtable, then files from newest to oldest. A **Bloom filter** per file skips files that cannot hold the key.
- Compaction merges files, drops overwritten values and applies deletes (tombstones). It costs background I/O and space, and causes write amplification of its own.
- Strengths: high write throughput, good compression.

## Durability

- `write()` only hands data to the OS. `fsync` forces it to disk. Skipping it risks losing acknowledged writes on power failure.
- Atomic file replace: write a temp file in the same directory, `fsync` it, `rename` over the target, then `fsync` the directory.
- Torn writes: checksum each log record so recovery stops at the first damaged one.
- Group commit batches several transactions into one `fsync`.

## MVCC

Multi-version concurrency control keeps several versions of a row so readers do not block writers. Each transaction reads a snapshot. Old versions are cleaned up later (vacuum in PostgreSQL). Long-running transactions hold old versions alive and cause bloat.

## Indexes

- A B-tree index serves equality, range and ordered queries. A composite index `(a, b)` helps filters on `a` or on `a` and `b`, not on `b` alone.
- Covering indexes contain every column a query needs, avoiding the table lookup.
- Every index slows writes and uses space. Remove unused ones.
- Inverted indexes (term to document list) power text search ([project search-engine](../projects/search-engine/README.md)).

## Choosing

- Mixed reads and writes with transactions and ad hoc queries: a B-tree relational database.
- Heavy sustained writes, time series, event logs: LSM-based or an append-oriented store.
- Always measure on your own workload and data shape.
