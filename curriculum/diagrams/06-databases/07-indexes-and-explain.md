*Figure: without an index the database reads every row and sorts them. A composite index on `(user_id, created_at)` jumps to one user's rows, already in date order, so no sort is needed.*

```mermaid
flowchart LR
    Q["WHERE user_id = 3<br>ORDER BY created_at DESC<br>LIMIT 10"] --> P{"Index on<br>(user_id, created_at)?"}
    P -- "no" --> S["SCAN orders (all rows)<br>then TEMP B-TREE for ORDER BY"]
    P -- "yes" --> I["SEARCH orders USING INDEX<br>read 10 entries backwards<br>no sort step"]
```
