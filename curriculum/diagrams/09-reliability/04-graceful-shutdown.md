*Figure: on SIGTERM the server stops accepting new work, lets in-flight requests finish within a deadline, and then exits. New requests during the drain get 503 so the load balancer retries elsewhere.*

```mermaid
sequenceDiagram
    participant O as Orchestrator
    participant S as Server
    participant W as In-flight requests
    O->>S: SIGTERM
    S->>S: draining = true, readiness fails
    Note over S: new requests get 503
    S->>W: wait for in-flight count to reach 0
    alt all finish before the deadline
        W-->>S: drained
        S->>O: exit 0
    else deadline passes
        S->>O: exit (remaining requests cut off)
    end
```
