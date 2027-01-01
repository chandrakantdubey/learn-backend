*Figure: the breaker opens after `threshold` consecutive failures, rejects calls while open, and lets one probe through after the reset timeout.*

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Closed
    Closed --> Open: threshold failures
    Open --> HalfOpen: timeout elapsed
    HalfOpen --> Closed: probe succeeds
    HalfOpen --> Open: probe fails
    state "Half open" as HalfOpen
    note right of Closed: calls pass through, a success resets the count
    note right of Open: calls fail fast, no request reaches the dependency
```
