*Figure: when a hot key expires, many requests miss at once. Single-flight lets the first one load the value while the rest wait for the same result, so the database sees one query instead of a stampede.*

```mermaid
sequenceDiagram
    participant R1 as Request 1
    participant R2 as Request 2..N
    participant C as Cache + single-flight
    participant DB as Database
    R1->>C: get(product:7)
    C->>C: miss, no load in flight: start one
    C->>DB: SELECT ... WHERE id = 7
    R2->>C: get(product:7)
    C->>C: miss, load in flight: wait
    DB-->>C: row
    C->>C: store with TTL, evict least recently used if full
    C-->>R1: value
    C-->>R2: same value (no extra query)
```
