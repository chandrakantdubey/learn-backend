*Figure: mutation testing runs your checks against the correct code, which must pass, and against planted bugs, each of which must make a check fail. A mutant that survives points at a missing test.*

```mermaid
flowchart LR
    C["your check()"] --> OK["correct implementation"]
    C --> M1["mutant: > instead of >="]
    C --> M2["mutant: round instead of floor"]
    C --> M3["mutant: unknown code ignored"]
    OK --> R1["must pass"]
    M1 --> R2["must fail: killed"]
    M2 --> R3["passes: survivor,<br>add a boundary input like 1006"]
    M3 --> R4["must fail: killed"]
```
