*Figure: vector clocks travel with messages. A receive takes the element-wise maximum and then increments its own entry, so causally related events compare as before or after, and independent ones compare as concurrent.*

```mermaid
sequenceDiagram
    participant A
    participant B
    participant C
    A->>A: tick: {a:1}
    A->>B: send {a:2}
    B->>B: receive: max then tick = {a:2, b:1}
    C->>C: tick: {c:1}
    Note over B,C: {a:2, b:1} vs {c:1}: concurrent
    B->>C: send {a:2, b:2}
    C->>C: receive = {a:2, b:2, c:2}
    Note over A,C: {a:2} is before {a:2, b:2, c:2}
```
