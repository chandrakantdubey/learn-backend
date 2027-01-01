# Health checks

Orchestrators and load balancers ask your service "are you alive?" and "can you take traffic?". **Liveness** says restart me if I am stuck, and must not depend on other systems. **Readiness** says send me traffic, and reflects dependencies such as the database. A readiness check that also fails when an optional dependency is down can take every instance out of rotation at once, so mark optional checks as non-critical.

## Your task

- `run_health(checks)` where `checks` is a list of `{"name": str, "fn": callable, "critical": bool}` (`critical` defaults to `True`). A check passes if `fn()` returns normally and fails if it raises any exception. Run every check, even after a failure.
- Return `{"status": ..., "checks": {name: {"status": "up"}}}`. A failed check is `{"status": "down", "error": str(exception)}`.
- Overall `status`: `"down"` if any **critical** check failed, otherwise `"degraded"` if any non-critical check failed, otherwise `"ok"`.
- `http_status(report)` returns `503` for `"down"` and `200` for `"ok"` and `"degraded"`.
- `liveness()` returns `{"status": "ok"}` and checks nothing. Liveness must never call dependencies.
- Duplicate check names raise `ValueError`.

## Run

```bash
npm run py -- check 10.03
```

Background: [JavaScript version](../../../node/10-operations/03-health-checks/README.md), [resilience patterns](../../../../guides/resilience-patterns.md).
