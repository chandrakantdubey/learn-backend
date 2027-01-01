# Health checks

Orchestrators and load balancers ask your service "are you alive?" and "can you take traffic?". **Liveness** says restart me if I am stuck, and must not depend on other systems. **Readiness** says send me traffic, and reflects dependencies such as the database. A readiness check that also fails when an optional dependency is down can take every instance out of rotation at once, so mark optional checks as such.

## Your task

```go
type Check struct {
	Name     string
	Fn       func() error
	Optional bool // a failure degrades the service instead of taking it down
}
type Result struct{ Status, Error string }
type Report struct {
	Status string
	Checks map[string]Result
}
```

- `RunHealth(checks []Check) (Report, error)` runs every check, even after a failure. A check passes when `Fn` returns `nil`. Passing results are `Result{Status: "up"}`, failures are `Result{Status: "down", Error: err.Error()}`. Duplicate names return an error.
- Overall `Status`: `"down"` if any non-optional check failed, otherwise `"degraded"` if any optional check failed, otherwise `"ok"`.
- `HTTPStatus(r Report) int` returns `503` for `"down"` and `200` for `"ok"` and `"degraded"`.
- `Liveness() Report` returns status `"ok"` with an empty non-nil `Checks` map and checks nothing. Liveness must never call dependencies.

## Run

```bash
npm run go -- check 10.03
```

Background: [JavaScript version](../../../node/10-operations/03-health-checks/README.md), [resilience patterns](../../../../guides/resilience-patterns.md).
