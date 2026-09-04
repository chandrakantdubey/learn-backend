# Master Skill Coverage

Canonical source: `learn-fullstack/docs/master-skill-universe.md`.

## Primary ownership

- Section 2 — Networking: service-side HTTP, REST, gRPC, WebSockets, SSE, proxies and load-balancer integration.
- Section 5 — Backend: Node/Python services, APIs, Fastify/FastAPI, validation, errors, idempotency, retries, timeouts, circuit breakers, bulkheads, gateways, webhooks, jobs and streaming.
- Authentication/authorization: sessions, JWT, OAuth/OIDC, RBAC/ABAC, API keys, secrets and password hashing.
- Messaging: Kafka, SQS, RabbitMQ, Redis Streams, queues/topics, consumer groups, ordering, delivery semantics, DLQs, retries and event-driven systems.
- Section 17 — Testing: API/integration/backend testing and performance debugging.

## Handoff

Fullstack owns browser→API→domain→data flow, cross-layer contracts, transaction/consistency boundaries, end-to-end security/observability, capacity and architecture.

## Rule

Backend mechanics stay here; Fullstack decides how services fit together.
