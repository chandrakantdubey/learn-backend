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

*Figure: a B-tree updates pages in place after logging the change. An LSM tree appends to a memtable and flushes sorted files that compaction merges later.*

```mermaid
flowchart LR
    subgraph BTree["B-tree"]
        direction TB
        W1["write"] --> WAL1["append to WAL"] --> PG["update the page in place"]
    end
    subgraph LSM["LSM tree"]
        direction TB
        W2["write"] --> WAL2["append to WAL"] --> MT["memtable (sorted, in memory)"]
        MT --> SST["flush: immutable SSTable"]
        SST --> CMP["compaction merges files,<br>drops old versions"]
    end
```

## Durability

- `write()` only hands data to the OS. `fsync` forces it to disk. Skipping it risks losing acknowledged writes on power failure.
- Atomic file replace: write a temp file in the same directory, `fsync` it, `rename` over the target, then `fsync` the directory.
- Torn writes: checksum each log record so recovery stops at the first damaged one.
- Group commit batches several transactions into one `fsync`.

*Figure: an LSM read checks the memtable, then each file from newest to oldest, skipping files whose Bloom filter says the key is absent.*

```mermaid
flowchart TD
    R["get(k)"] --> MT{"in memtable?"}
    MT -- "yes" --> V["value"]
    MT -- "no" --> F1{"file 3 Bloom filter:<br>maybe?"}
    F1 -- "no" --> F2{"file 2 Bloom filter:<br>maybe?"}
    F1 -- "maybe" --> S1["search file 3"]
    S1 -- "found" --> V
    S1 -- "not found" --> F2
    F2 -- "maybe" --> S2["search file 2"]
    S2 --> V
```

## MVCC

Multi-version concurrency control keeps several versions of a row so readers do not block writers. Each transaction reads a snapshot. Old versions are cleaned up later (vacuum in PostgreSQL). Long-running transactions hold old versions alive and cause bloat.

*Figure: with MVCC each transaction reads a snapshot, so a reader sees the old row version while a writer creates a new one, and neither blocks the other.*

```mermaid
sequenceDiagram
    participant R as Reader (snapshot at t1)
    participant DB as Row versions
    participant W as Writer
    R->>DB: read row 7
    DB-->>R: version from t0
    W->>DB: update row 7, new version at t2
    R->>DB: read row 7 again
    DB-->>R: still version from t0
    Note over DB: vacuum removes t0 when no snapshot needs it
```

## Indexes

- A B-tree index serves equality, range and ordered queries. A composite index `(a, b)` helps filters on `a` or on `a` and `b`, not on `b` alone.
- Covering indexes contain every column a query needs, avoiding the table lookup.
- Every index slows writes and uses space. Remove unused ones.
- Inverted indexes (term to document list) power text search ([project search-engine](../projects/search-engine/README.md)).

## Choosing

- Mixed reads and writes with transactions and ad hoc queries: a B-tree relational database.
- Heavy sustained writes, time series, event logs: LSM-based or an append-oriented store.
- Always measure on your own workload and data shape.
