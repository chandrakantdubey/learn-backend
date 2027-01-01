*Figure: liveness only says the process is not stuck, so it never calls dependencies. Readiness runs the dependency checks: a critical failure takes the instance out of rotation, an optional failure only marks it degraded.*

```mermaid
flowchart TD
    O["Orchestrator / load balancer"] --> L["GET /livez"]
    O --> R["GET /readyz"]
    L --> L1["200 always while the process runs<br>(no dependency calls)"]
    R --> C{"run every check"}
    C --> DB["database: critical"]
    C --> RC["recommendations: optional"]
    DB -- "down" --> D503["status down: 503<br>stop sending traffic"]
    RC -- "down" --> DEG["status degraded: 200<br>keep serving"]
    DB -- "up" --> OK["status ok: 200"]
```
