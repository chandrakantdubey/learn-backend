*Figure: the data change and the event are written in one transaction. A separate relay publishes outbox rows at least once, and the consumer's inbox drops duplicates by message id.*

```mermaid
flowchart LR
    subgraph Service["Order service"]
        T["one transaction:<br>UPDATE orders<br>INSERT outbox row"] --> OB[("outbox")]
        RL["relay"] --> OB
    end
    RL -- "publish, then mark sent<br>(at least once)" --> BR[["message broker"]]
    BR --> IN{"Consumer inbox:<br>message id seen?"}
    IN -- "yes" --> SKIP["skip duplicate"]
    IN -- "no" --> H["handle, then record id"]
```
