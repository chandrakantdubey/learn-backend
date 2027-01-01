*Figure: an offset page shifts when a row is inserted before it, so the client sees an item twice. A cursor page continues after the last id seen and is unaffected.*

```mermaid
flowchart LR
    subgraph Offset["OFFSET 3 LIMIT 3"]
        direction TB
        O1["page 1: ids 1, 2, 3"] --> O2["row 0 inserted"]
        O2 --> O3["page 2 starts at row 4:<br>ids 3, 4, 5 (3 repeats)"]
    end
    subgraph Cursor["after id 3, LIMIT 3"]
        direction TB
        K1["page 1: ids 1, 2, 3<br>cursor = 3"] --> K2["row 0 inserted"]
        K2 --> K3["page 2: WHERE id > 3:<br>ids 4, 5, 6"]
    end
```
