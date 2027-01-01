*Figure: every change to a prompt, model or retrieval setting runs the eval set. The run is compared with the baseline, and the release is blocked when the pass rate drops or a case that used to pass now fails.*

```mermaid
flowchart LR
    CH["prompt, model or<br>retrieval change"] --> RUN["run every eval case<br>exact, contains, regex, json scorers"]
    RUN --> REP["report: pass rate<br>and per-case results"]
    BASE[("baseline report")] --> CMP["compare: regressions,<br>fixes, added, removed"]
    REP --> CMP
    CMP --> G{"pass rate >= minimum<br>and regressions <= allowed?"}
    G -- "yes" --> SHIP["ship, new baseline"]
    G -- "no" --> BLOCK["block the release"]
```
