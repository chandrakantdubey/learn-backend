# Backend Engineering

`learn-backend` is the deep backend-engineering source in the nine-repository learning system.

It is implementation-first: understand the mechanism, build it, break it, debug it, measure it, secure it, and operate it.

## What belongs here

- HTTP and API implementation
- Node.js / TypeScript backend engineering
- Python backend engineering
- FastAPI, Fastify and service-framework patterns
- authentication and authorization implementation
- PostgreSQL access, transactions and connection pooling
- Redis, caching and invalidation
- background jobs, queues and workers
- WebSockets and streaming
- event-driven services and distributed-backend mechanics
- backend testing, performance and production debugging
- AI/LLM backend implementation

## What does not belong here

Cross-layer architecture that requires frontend + backend + data + infrastructure belongs in `learn-fullstack`.

Examples:

- browser-to-service architecture
- end-to-end API contracts
- system-wide consistency decisions
- organization-wide security boundaries
- capacity planning and SLO design
- fullstack project architecture

## Canonical stack

Primary:

- TypeScript / Node.js / Fastify
- Python / FastAPI / Pydantic
- PostgreSQL / SQLAlchemy / Alembic
- Redis
- focused workers and queues
- OpenAPI
- pytest / Vitest / Testcontainers
- structured logging and OpenTelemetry

Awareness and alternatives should be understood without creating competing canonical paths.

## Learning path

1. HTTP and request lifecycle
2. API design and validation
3. Node.js runtime and service implementation
4. Python runtime and service implementation
5. PostgreSQL and transaction-aware data access
6. Redis and caching
7. authentication and authorization
8. testing and failure handling
9. background work and messaging
10. WebSockets and streaming
11. distributed systems and reliability
12. performance and production operations
13. AI/LLM backend patterns

## Mastery bar

For every major topic:

**Explain → Implement → Break → Debug → Measure → Secure → Operate → Defend trade-offs**

## Integration

- `INTEGRATION.md` defines ownership with `learn-fullstack`.
- `ENGINEERING-MAP.md` is the canonical map of backend depth and handoffs.
- `learn-fullstack` owns synthesis rather than duplicating backend reference material.
