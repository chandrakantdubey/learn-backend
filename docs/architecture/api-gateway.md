# API gateway

## Requirements

- Single entry point for clients to many backend services.
- Cross-cutting concerns in one place: authentication, rate limiting, routing, TLS, logging, request limits.
- Add little latency and no single point of failure.

## Responsibilities

| Concern | What the gateway does |
|---|---|
| Routing | map host and path to a service, with weighted routing for canaries |
| Authentication | verify tokens, reject invalid ones, pass identity downstream as trusted headers or a signed token |
| Authorization | coarse checks (scope, tenant). Fine-grained checks stay in the services |
| Rate limiting | per key and per route ([rate limiter service](rate-limiter-service.md)) |
| Resilience | timeouts, retries for idempotent calls only, circuit breakers ([resilience patterns](../../guides/resilience-patterns.md)) |
| Protocol | TLS termination, HTTP/2, WebSocket upgrade, request and response size limits |
| Observability | request id, access logs, metrics, trace context propagation |
| Transformation | header rewriting, version routing. Avoid business logic |

## Design

- Stateless instances behind a layer 4 load balancer, scaled horizontally.
- Configuration (routes, limits, keys) loaded from a store and hot-reloaded, with versioning and validation before activation.
- Backends registered via service discovery, with health checks removing bad instances.
- Strip incoming trusted headers from the outside, so a client cannot claim to be someone else.

Build the core yourself in the [reverse-proxy project](../../projects/reverse-proxy/README.md): routing, connection reuse, hop-by-hop header handling, timeouts and health checks.

*Figure: the gateway is a stateless pipeline in front of the services. Configuration is loaded from a store and validated before it is used.*

```mermaid
flowchart LR
    C["clients"] --> LB["L4 load balancer"]
    LB --> PIPE
    subgraph PIPE["gateway instances: one pipeline per request"]
        direction LR
        TLS["TLS"] --> AUTH["auth"] --> RL["rate limit"] --> ROUTE["route"] --> RES["timeouts, retries, breaker"]
    end
    RES --> S1["orders service"]
    RES --> S2["users service"]
    CFG[("routes, keys, limits<br>versioned config")] -. "validated hot reload" .-> PIPE
```

## Failure modes

- Gateway overload: shed load early, per-client limits, and separate pools per backend (bulkheads).
- Slow backend: per-route timeouts shorter than the client's, so threads and sockets are released.
- Bad config push: validate, roll out gradually, keep last known good.
- Retry amplification: retry only idempotent requests, with a budget.

*Figure: a slow backend must not consume every gateway connection. Per-route timeouts, a breaker and a separate connection pool per backend keep other routes healthy.*

```mermaid
flowchart LR
    REQ["requests"] --> GW["gateway"]
    GW --> P1["pool: orders<br>max 100"] --> ORD["orders: slow"]
    GW --> P2["pool: users<br>max 100"] --> USR["users: healthy"]
    P1 --> BR{"breaker open?"}
    BR -- "yes" --> FAST["503 at once<br>users route unaffected"]
```

## Trade-offs

A shared gateway centralizes policy but becomes a hot spot for changes and a shared failure domain. Per-team gateways or a service mesh sidecar distribute that at the price of more moving parts. Keep the gateway thin: put business rules in services.
