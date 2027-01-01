*Figure: two clients read version 3. The first PATCH wins and bumps the version to 4. The second PATCH still sends `If-Match: 3`, so it is rejected instead of silently overwriting the first change.*

```mermaid
sequenceDiagram
    participant A as Client A
    participant S as Server
    participant B as Client B
    A->>S: GET /doc
    S-->>A: version 3
    B->>S: GET /doc
    S-->>B: version 3
    A->>S: PATCH {"title": "New"}, If-Match 3
    S-->>A: 200, version 4
    B->>S: PATCH {"tags": null}, If-Match 3
    S-->>B: 412 or 409 version conflict
    Note over B: re-read version 4, merge, retry
```
