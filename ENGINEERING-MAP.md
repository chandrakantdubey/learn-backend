# Backend Engineering Map

## Role in the learning system

`learn-backend` owns backend implementation depth. `learn-fullstack` owns cross-layer synthesis and architecture judgment.

## Source coverage

The existing backend curriculum and notes are the source material. Consolidate overlapping explanations conceptually rather than deleting useful depth.

### Foundations

- request/response lifecycle
- HTTP methods, status codes, headers, caching and streaming
- routing, middleware, dependency injection
- serialization and validation
- errors and exception boundaries
- synchronous vs asynchronous I/O

### Runtime engineering

- Node.js event loop, libuv, streams and buffers
- Python asyncio, threads, processes and cancellation
- connection pools, file descriptors and resource limits
- concurrency, backpressure and graceful shutdown

### API/service engineering

- REST resource design
- OpenAPI and stable contracts
- pagination, filtering and sorting
- idempotency
- timeouts, retries and deadlines
- authentication and authorization
- rate limiting
- webhooks
- WebSockets and server streaming

### Data and state

- SQL-backed repositories
- transactions and isolation
- optimistic/pessimistic concurrency
- connection-pool behavior
- Redis caching and invalidation
- background jobs and durable work

### Distributed backend

- queues vs streams
- delivery semantics
- ordering and deduplication
- consumer failure and retry policy
- outbox/inbox patterns
- sagas/workflows
- consistency and failure modeling

### Production

- structured logs
- metrics and traces
- profiling and load testing
- dependency failure handling
- health/readiness
- deployment and rollback concerns
- security threat modeling and least privilege

### AI backend

- model API integration
- streaming responses
- retrieval services
- provider fallback and budgets
- tool execution boundaries
- prompt/tool input validation
- evaluation and model observability

## Canonical technologies

Primary implementation path:

`TypeScript → Node.js → Fastify → OpenAPI → PostgreSQL/Redis → workers`

and

`Python → FastAPI → Pydantic → SQLAlchemy → PostgreSQL/Redis → workers`

Testing and operations:

`Vitest/pytest → Testcontainers → structured logs → OpenTelemetry`

## Handoff to learn-fullstack

Backend hands off these decisions for cross-layer synthesis:

- browser ↔ API contracts
- frontend/server state boundaries
- end-to-end auth and trust boundaries
- transaction ↔ event ↔ cache consistency
- system-wide retries and deadlines
- capacity, SLOs and cost
- architecture and service-boundary trade-offs
- complete project flows

## Definition of done

A backend topic is complete when the learner can explain the mechanism, implement the normal path, identify failure modes, test boundaries, inspect production behavior, secure it, and defend the trade-offs.
