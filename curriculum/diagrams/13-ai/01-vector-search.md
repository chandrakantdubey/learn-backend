*Figure: the query is embedded into the same vector space as the stored chunks. The metadata filter runs before ranking, so a tenant only ever ranks its own rows and still gets k results.*

```mermaid
flowchart LR
    Q["question"] --> E["embed: vector q"]
    E --> F{"filter by metadata<br>tenant = acme, lang = en"}
    DB[("index: id, vector, metadata")] --> F
    F --> S["score = cosine(q, v)<br>for each remaining row"]
    S --> K["sort by score, ties by id<br>return top k"]
```
