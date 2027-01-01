*Figure: an inner join keeps only customers with orders. A left join keeps every customer and fills missing orders with NULL, which is how you find customers who never ordered.*

```mermaid
flowchart LR
    subgraph Inner["customers JOIN orders"]
        direction TB
        I1["Ana + order 1"]
        I2["Ana + order 2"]
        I3["Bo + order 3"]
    end
    subgraph Left["customers LEFT JOIN orders"]
        direction TB
        L1["Ana + order 1"]
        L2["Ana + order 2"]
        L3["Bo + order 3"]
        L4["Eli + NULL<br>(never ordered)"]
    end
```
