*Figure: with an ETag, the second request sends the tag back. If the resource has not changed, the server answers 304 with no body and the client reuses its copy.*

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server
    C->>S: GET /report
    S-->>C: 200, ETag "a1b2", body (40 KB)
    Note over C: later
    C->>S: GET /report, If-None-Match "a1b2"
    alt unchanged
        S-->>C: 304 Not Modified, no body
    else changed
        S-->>C: 200, ETag "c3d4", new body
    end
```
