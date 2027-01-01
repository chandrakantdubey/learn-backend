# Deep-dive guides

Reference notes that explain the *why* behind the lessons. Each lesson links to its guide; read the guide when you want the full mental model, failure modes and trade-offs.

## Concept guides

| Guide | Covers | Practice it in |
|---|---|---|
| [HTTP and API contracts](http-and-api-contracts.md) | methods, status codes, error shape, retries, conditional requests, compatibility | lessons [04](../curriculum/http/README.md), [05](../curriculum/api-design/README.md) |
| [Data and transactions](data-and-transactions.md) | constraints, transaction boundaries, concurrency, migrations | lessons [06](../curriculum/databases/README.md) |
| [Identity and authorization](identity-and-authorization.md) | authentication, sessions and tokens, resource-level access control | lessons [07](../curriculum/security/README.md) |
| [Async work and messaging](async-work-and-messaging.md) | queues, retries, duplicate delivery, ordering, outbox | lessons [02](../tracks/node/02-async), [09](../curriculum/reliability/README.md) |
| [Testing, observability and operations](testing-observability-operations.md) | test strategy, logs/metrics/traces, health, runbooks | lessons [08](../curriculum/testing/README.md), [10](../curriculum/operations/README.md) |
| [AI backends](ai-backends.md) | calling models, RAG, tools and agents, evals, observability, security | lessons [13](../curriculum/ai/README.md), project [llm-client](../projects/llm-client/README.md) |
| [Distributed systems](distributed-systems.md) | consistency, replication, partitioning, consensus | lessons [11](../curriculum/distributed/README.md) |
| [Scalability and caching](scalability-and-caching.md) | capacity, caching patterns, load shedding | lessons [09.03](../tracks/node/09-reliability/03-lru-cache-single-flight), [12](../curriculum/performance/README.md) |
| [Storage engines](storage-engines.md) | B-trees, LSM trees, WAL, MVCC, indexes | project [kv-store](../projects/kv-store/README.md) |
| [Resilience patterns](resilience-patterns.md) | timeouts, retries, breakers, bulkheads | lessons [09](../curriculum/reliability/README.md) |
| [Observability and SLOs](observability-and-slos.md) | signals, SLOs, burn-rate alerts, incidents | lessons [10](../curriculum/operations/README.md) |
| [Delivery and migrations](delivery-and-migrations.md) | pipelines, release strategies, expand and contract | lessons [06.08](../tracks/node/06-databases/08-migrations) |
| [Multi-tenancy and security architecture](multi-tenancy-and-security-architecture.md) | tenant isolation, authorization, threat modeling | lessons [07](../curriculum/security/README.md) |
| [Performance engineering](performance-engineering.md) | measuring, percentiles, queueing, Node profiling | lessons [12](../curriculum/performance/README.md) |
| [Engineering practice](engineering-practice.md) | design docs, reviews, debt, on-call | [templates](../docs/templates/design-doc.md) |

## Node.js references

Long references to read in sections, not front to back.

- [Node.js runtime](node-runtime-guide.md): event loop, modules, streams, workers, diagnostics.
- [Raw HTTP server](node-http-server-guide.md): `node:http` below any framework.
- [Express in production](express-production-guide.md): routing, middleware, errors, security and deployment with Express.
