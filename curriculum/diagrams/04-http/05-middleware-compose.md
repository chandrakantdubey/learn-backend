*Figure: middleware runs like an onion. Each layer runs code before calling `next`, the handler runs in the middle, and the layers finish in reverse order. A layer that does not call `next` short-circuits the rest.*

```mermaid
sequenceDiagram
    participant C as Client
    participant L as logging
    participant A as auth
    participant H as handler
    C->>L: request
    L->>A: next()
    A->>H: next()
    H-->>A: response
    A-->>L: returns
    L-->>C: response (and log line)
    Note over A: without a valid token,<br>auth returns 401 and never calls next()
```
