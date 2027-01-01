# File storage and sync

## Requirements

- Upload, download, and share files. Sync changes across a user's devices.
- Large files (GBs), resumable transfers, versions.
- Durable storage. Efficient use of bandwidth and space.

## Architecture

Separate **metadata** from **blobs**.

- Metadata service: file tree, names, versions, permissions, chunk lists. Relational database, partitioned by user or workspace.
- Blob store (object storage): immutable chunks addressed by content hash.
- Clients upload chunks directly to the blob store using short-lived pre-signed URLs, so file bytes do not pass through your application servers.

*Figure: metadata and file bytes are stored separately. Clients upload chunks straight to object storage with short-lived pre-signed URLs, so the application servers never carry file data.*

```mermaid
flowchart LR
    C["desktop and mobile clients"] --> API["metadata service"]
    API --> MDB[("metadata DB<br>tree, versions, chunk lists")]
    API -- "pre-signed URLs" --> C
    C -- "chunk bytes" --> OBJ[("object storage<br>chunks by SHA-256")]
    API --> LOG[("change log per user")]
    LOG -- "long poll / WebSocket" --> C
```

## Chunking and deduplication

1. Split files into fixed-size chunks (for example, 4 MB) or content-defined chunks, which keep boundaries stable when bytes are inserted.
2. Hash each chunk (SHA-256). Ask the server which hashes it lacks. Upload only those.
3. A file version is an ordered list of chunk hashes. Identical chunks are stored once across files and users.
4. Editing a large file uploads only changed chunks.

Resumable uploads follow from this: after a failure the client asks which chunks exist and sends the rest.

*Figure: the client hashes every chunk and uploads only the ones the server does not have, so editing a large file sends only the changed chunks.*

```mermaid
sequenceDiagram
    participant C as Client
    participant M as Metadata service
    participant O as Object storage
    C->>C: split file, hash each chunk
    C->>M: which of h1..h8 are missing?
    M-->>C: h3, h7 + upload URLs
    C->>O: PUT h3
    C->>O: PUT h7
    C->>M: commit version 12 = [h1..h8], base version 11
    M-->>C: committed, appended to the change log
```

## Sync protocol

- Each device keeps a cursor into a per-user change log.
- A device polls or listens (long poll, WebSocket) for changes after its cursor, downloads new metadata and missing chunks, and applies them.
- Local changes are committed with the base version they were derived from.

## Conflicts

If two devices edit the same base version, the second commit is rejected as a conflict. Keep both: store one as the new version and the other as a "conflicted copy". For text collaboration use CRDTs or operational transformation ([lesson 11.04](../../tracks/node/11-distributed/04-crdts)).

*Figure: two devices edit the same base version. The first commit wins, and the second is kept as a conflicted copy instead of silently overwriting the first.*

```mermaid
sequenceDiagram
    participant L as Laptop
    participant M as Metadata service
    participant P as Phone
    L->>M: commit on base version 11
    M-->>L: ok, version 12
    P->>M: commit on base version 11
    M-->>P: conflict: current is 12
    P->>M: commit as report (conflicted copy).docx
    Note over L,P: both versions kept, nothing lost
```

## Durability and cost

- Replicate across zones. Verify chunk hashes on read and with periodic scrubbing.
- Move cold data to cheaper tiers. Delete unreferenced chunks with reference counting plus a grace period, because deleting a chunk still referenced by a racing upload loses data.
- Compare replicas with Merkle trees to find differences quickly.

## Trade-offs

Smaller chunks dedupe better but increase metadata and request counts. Client-side encryption prevents server-side deduplication across users. Eventual consistency on sync is acceptable if conflicts are visible and nothing is silently lost.
