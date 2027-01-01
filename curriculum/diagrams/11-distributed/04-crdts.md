*Figure: in an OR-Set every add creates a unique tag and a remove deletes only the tags it has seen. A concurrent add on another replica carries a new tag, so after merging the item is still present.*

```mermaid
sequenceDiagram
    participant A as Replica A
    participant B as Replica B
    A->>A: add(x) tag a:1
    A->>B: merge: B now has x {a:1}
    B->>B: remove(x) removes tag a:1
    A->>A: add(x) again, tag a:2 (concurrent with the remove)
    A->>B: merge both ways
    B->>A: merge both ways
    Note over A,B: x has tag a:2, which no remove has seen: both replicas keep x
```
