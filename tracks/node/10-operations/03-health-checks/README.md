# Liveness, readiness and health checks

An orchestrator (Kubernetes, ECS, a load balancer) must know two different things about an instance.

- **Liveness**: "is the process stuck and in need of a restart?" It checks only the process itself. A liveness probe that calls the database turns a database outage into a restart loop of every instance, which makes the outage worse.
- **Readiness**: "should this instance receive traffic right now?" It checks what the instance needs to serve requests: the database, required caches. Failing readiness removes the instance from rotation without restarting it. It also fails during startup (warming up) and during shutdown (draining).

<!-- diagram:10-operations/03-health-checks -->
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
<!-- /diagram:10-operations/03-health-checks -->

## Concepts

- Every dependency check needs its own **timeout**. A hung database connection must not make the health endpoint hang.
- Run checks **in parallel**; the endpoint's latency is the slowest check, not the sum.
- Mark each dependency **critical** or not. A failing recommendations service degrades the product (`degraded`, still `200`); a failing primary database means `503`.
- **Cache** results for a short time (seconds). Probes from many load balancers can otherwise hammer a dependency.
- Do not leak error details (hostnames, connection strings) to the public endpoint. Return `down` and a generic reason; log the real error.

## Your task

`createHealth({ checks, timeoutMs = 1000, cacheMs = 0, now = Date.now, onError = () => {} })` where `checks` is `{ name: { check: async () => void, critical: true } }` (`critical` defaults to `true`; a check fails by throwing/rejecting):

- `liveness()` returns `{ status: 200, body: { status: 'ok' } }` and never runs checks.
- `readiness()` returns a promise of `{ status, body }`:
  - while shutting down (see `setShuttingDown()`): `{ status: 503, body: { status: 'shutting_down' } }` without running checks;
  - otherwise run all checks in parallel, each limited to `timeoutMs`. `body.checks[name]` is `{ status: 'up', ms }` or `{ status: 'down', ms, reason }` with `reason` either `'timeout'` or `'error'`, where `ms` is the elapsed integer milliseconds measured with `now()`;
  - any critical check down: `status 503`, `body.status 'unavailable'`; else any non-critical down: `status 200`, `body.status 'degraded'`; else `status 200`, `body.status 'ok'`;
  - call `onError(name, err)` for every failure (with a `TimeoutError`-named error on timeout);
  - when `cacheMs > 0`, a result younger than `cacheMs` is returned again without re-running checks, and concurrent calls share one run.
- `setShuttingDown()` flips the flag permanently.

## Run

```bash
npm run check -- 10.03
```

## Going deeper

[Testing, observability and operations](../../../../guides/testing-observability-operations.md).
