*Figure: nodes and keys hash onto the same ring. A key belongs to the first node point clockwise from it. Each node owns many virtual points, so adding node D moves only the keys that now fall before D's points.*

```mermaid
flowchart LR
    K1(("key user:42")) -- "clockwise" --> A1["A#17"]
    K2(("key cart:9")) -- "clockwise" --> B3["B#3"]
    K3(("key order:5")) -- "clockwise" --> C8["C#8"]
    subgraph Ring["hash ring (0 .. 2^32 - 1)"]
        direction LR
        A1 --- B3 --- C8 --- A4["A#4"] --- B9["B#9"] --- C2["C#2"]
    end
    N["add node D: its points land between<br>existing points, about 1/N of keys move to D"] -.-> Ring
```
