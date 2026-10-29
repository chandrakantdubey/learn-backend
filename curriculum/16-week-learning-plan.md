# Backend Engineering Learning Plan

A flexible sequence for learning backend engineering through concepts, implementation and progressively larger projects. It assumes basic programming familiarity. The week labels are optional planning aids: spend more time where your evidence is weak, and skip material you can already demonstrate.

## How to use this curriculum

- Choose Python or TypeScript as your primary implementation language for the projects. Treat the other language and alternative frameworks as comparison paths, not a requirement to rebuild every milestone twice.
- Keep daily algorithms practice optional and sustainable; prioritize understanding, spaced review and project work over arbitrary quotas.
- Keep one evolving service or a few small labs. For each milestone, record the design, tests, failure behavior and evidence that the learning outcome works.
- Use official documentation as the primary reference. Use the official resource index in `docs/resources.md` for current references; choose additional courses only when they fill a specific gap.
- Use framework documentation for current APIs. The curriculum is organized around capabilities, not a required tool version.

## Capability sequence

| Phase | Topic | Evidence |
|---|---|---|
| 0 | Language and runtime | Small programs in Python and JavaScript/TypeScript; explain async and resource behavior |
| 1 | Computer science and DSA | Derive and analyze common structures and algorithms |
| 2 | HTTP and networking | Inspect requests and build a minimal server |
| 3 | Service frameworks and API contracts | Implement validation, errors and versioned contracts |
| 4 | Data modeling and persistence | Design schema, constraints, transactions and migrations |
| 5 | Identity and security | Enforce authentication, authorization and least privilege |
| 6 | Testing and production practice | Test failure paths and add useful telemetry |
| 7 | Caching, real-time work and jobs | Handle stale state, retries, cancellation and reconnects |
| 8 | Messaging and distributed workflows | Design idempotent consumers and recovery paths |
| 9 | Architecture and system design | Defend a design against requirements and failure scenarios |
| 10 | Infrastructure and deployment | Build, deploy, observe and roll back a service |
| 11 | AI application integration | Evaluate a bounded model-backed service |
| 12 | Portfolio and interview practice | Present reproducible evidence and trade-offs |

This path is intentionally broad. Do not build every listed technology into one project. Choose the smallest stack that demonstrates the concept.

## Primary reference

See [the repository README](../README.md) and [official backend resources](../docs/resources.md) for the maintained entry path and current primary documentation.

---

# 🧱 PHASE 0 — Language & Runtime Mastery
**Weeks 1–2 (suggested)**

## Learning outcome

Build a small program in your chosen language, explain its runtime and async behavior, and show how it handles invalid input and persistence failures.

## 🧠 Concepts to Master

| Topic Area | Concepts |
|-----------|----------|
| Python Core | Variables, data types, control flow, functions, list/dict comprehensions, generators, decorators, context managers |
| Python OOP | Classes, inheritance, dunder methods, `@property`, abstract classes, `dataclasses`, Pydantic models |
| Python Async | `asyncio`, `async/await`, event loop, coroutines, `asyncio.gather`, and async network clients such as `httpx` |
| JavaScript Core | `var/let/const`, closures, scope chains, `this` keyword, `call/apply/bind`, prototypes, ES6+ |
| JS Async | Callbacks → Promises → `async/await`, `Promise.all/race/allSettled`, microtask queue internals |
| JS Event Loop | Call stack, Web APIs, callback queue, microtask queue, macrotasks — most asked JS interview topic |
| Node.js Runtime | V8, event loop, libuv I/O and worker pool, JavaScript execution model, worker threads, module system |
| Node.js Core Modules | `http`, `fs`, `path`, `crypto`, `stream`, `events`, `process`, `child_process`, `Buffer`, `os` |
| Systems concepts (optional) | Memory model, stack vs heap, pointers and compilation pipeline, using an introductory systems course if relevant |
| Tooling | `nvm`, `pyenv`, `npm`, `pip`, `virtualenv`, VSCode, Git basics, `.env` files, `black`/`prettier` |

## 🏆 Weeks 1–2 Practice: Runtime Foundations
- Build a small CLI in your chosen language with input validation, a few domain operations and file persistence.
- Test normal use, malformed input and a missing or unwritable data file.
- For Python, distinguish coroutine-based network I/O from blocking file I/O; use `asyncio.to_thread` or a library designed for async files if you need file work inside an async flow.
- For Node.js, use `fs/promises` and inspect stream backpressure with a bounded local example.
- If useful, port one small function or CLI command to the second language and compare error handling and async behavior.
- Use the test runner recommended by the resource guide (for example, pytest in Python or Node's built-in `node:test` runner).
- Keep a short note with a runnable example and a few precise observations; there is no required word count or problem quota.
---

# ⚡ PHASE 1 — Data Structures, Algorithms & CS Foundations
**Weeks 2–3 (suggested)**

## Learning outcome

Choose representative problems from the DSA path, implement them clearly, and explain their time and space costs and important edge cases.

## 🧠 Concepts to Master

| Topic Area | Concepts |
|-----------|----------|
| Complexity | Big-O notation, time/space trade-offs, amortized analysis, best/average/worst case |
| Arrays & Strings | Sliding window, two pointers, prefix sums, string manipulation, matrix traversal |
| Hash Maps & Sets | Collision handling, open addressing, hash functions, anagram problems, frequency maps |
| Stacks & Queues | Implementation, monotonic stack, BFS/DFS iterative, expression evaluation |
| Linked Lists | Singly/doubly linked, Floyd's cycle detection, reversal, merge sorted lists |
| Trees | Binary trees, BST, DFS/BFS traversals, lowest common ancestor, path problems |
| Graphs | Adjacency list/matrix, DFS, BFS, Dijkstra's, topological sort — used in microservice deps |
| Heaps | Min/max heap, heapify, k-th largest, merge k sorted — used in rate limiters + scheduling |
| Dynamic Programming | Memoization, tabulation, 1D/2D DP — knapsack, LCS, coin change patterns |
| Sorting & Searching | Merge sort, quick sort, binary search variants — used in DB query optimization |

## 🏆 Phase 1 Practice: DSA
- Follow the [DSA repository](https://github.com/chandrakantdubey/learn-dsa) for a structured topic path and linked practice set.
- Choose a manageable set of representative problems. For each, state the approach and test cases, implement it, analyze complexity and revisit it later without notes.
- Use a second language only when comparing language-specific trade-offs is useful.
- If preparing for interviews, add timed practice after you can solve and explain the patterns untimed. Use hints or editorial material after making a genuine attempt, then re-solve independently.
---

# 🌐 PHASE 2 — How the Internet Works: HTTP, Networking & Protocols
**Week 3 (suggested)**

## Learning outcome

Trace a request from DNS and transport through HTTP, then build or inspect a small local service and explain the protocol behavior you observed.

## 🧠 Concepts to Master

| Topic Area | Concepts |
|-----------|----------|
| The Internet | DNS resolution, IP addressing, TCP 3-way handshake, UDP vs TCP, ports, subnets |
| HTTP/1.1 | Request-response cycle, headers, methods, idempotency, body parsing |
| HTTP Status Codes | 2xx success, 3xx redirect, 4xx client error, 5xx server error — when to use each |
| HTTP/2 & HTTP/3 | Multiplexing, QUIC, header compression and how transport behavior affects latency |
| REST Constraints | Stateless, uniform interface, resource-based URLs, Richardson Maturity Model |
| Request/Response | Body parsing (JSON/form/multipart), content negotiation, `ETag`, `Cache-Control` |
| TLS & HTTPS | TLS negotiation, certificate validation, HSTS and secure transport for public web applications |
| WebSockets & SSE | WS handshake, full-duplex, Server-Sent Events — when to use vs polling |
| Raw Servers | HTTP servers without frameworks in Python (`socket`) and Node.js (`http` module) |
| API Testing | `curl`, Postman, Hoppscotch — reading raw request/response headers |

## 🏆 Week 3 Practice: Inspect HTTP
- Use `curl -i` against a local service and record the method, path, status, headers and body for a success and an error response.
- Build one small route with the standard library in your primary language, or inspect a framework request trace if raw networking is outside your current scope.
- Try a malformed request body and an unsupported method; document what your server returns and what a production framework would normally handle.
- Keep this lab bound to localhost. Do not treat a hand-written protocol parser as production-ready.
---

# ⚙️ PHASE 3 — Backend Frameworks: FastAPI, Express & NestJS
**Weeks 4–5 (suggested)**

## Learning outcome

Build one small API in your chosen framework with validated input, documented responses, and consistent error behavior.

## 🧠 Concepts to Master

| Topic Area | Concepts |
|-----------|----------|
| FastAPI Core | ASGI, Pydantic models, path/query params, request body, response models, status codes |
| FastAPI Advanced | Dependency injection system, background tasks, file uploads, middleware, lifespan events |
| FastAPI Internals | Starlette under the hood, ASGI vs WSGI, async request handling, `uvicorn`/`gunicorn` |
| Express.js Core | Routing, middleware chain, `req/res/next`, error handling middleware, static files |
| Express.js Advanced | Router modularization, controller/service pattern, `helmet`, `morgan`, `compression` |
| NestJS | Modules, controllers, services, providers, decorators, pipes, guards, interceptors, TypeScript |
| Validation | Pydantic v2 (Python), Zod / `class-validator` (Node.js) — runtime type safety for inputs |
| Configuration | `.env` files, environment config, `pydantic-settings`, `dotenv`, config modules |
| Project Structure | Feature-based vs layer-based architecture, clean architecture, dependency direction rules |
| API Documentation | OpenAPI/Swagger auto-generation, versioning endpoints, documenting error responses |

## 🏆 Weeks 4–5 Project: Small Validated API
- Choose FastAPI or Express as your primary framework and implement one resource with create, read, update and delete operations.
- Validate inputs at the boundary, return stable error shapes, document the request and response contract, and add a request identifier to logs.
- Write focused tests for a successful request, invalid input, missing records and an unexpected dependency failure.
- Add a migration only if the project uses a database. Keep a local run path; deploy only if it serves your learning or portfolio goal.
- Optional comparison: port one endpoint to another framework and describe the trade-offs without rebuilding the entire API.
---

# 🗄️ PHASE 4 — Databases, Data Modeling & the Data Layer
**Weeks 6–7 (suggested)**

## Learning outcome

Model related data in PostgreSQL, enforce invariants in the database, and explain one query plan and transaction boundary.

## 🧠 Concepts to Master

| Topic Area | Concepts |
|-----------|----------|
| SQL Fundamentals | SELECT, JOINs (inner/outer/cross/self), GROUP BY, HAVING, subqueries, CTEs, window functions |
| PostgreSQL Advanced | `EXPLAIN ANALYZE`, query planning, partial indexes, JSONB columns, full-text search, `pg_trgm` |
| Schema Design | Normalization (1NF–3NF), ERDs, FK/UK/CHECK constraints, enum types, composite keys |
| Indexing | B-tree, Hash, GIN, GIST indexes — when to use each, index bloat, query plan reading |
| Transactions | ACID properties, isolation levels, deadlock prevention, savepoints, optimistic vs pessimistic locking |
| SQLAlchemy (Python) | Core vs ORM mode, `async` session, relationship loading, `Alembic` migrations |
| Prisma (Node.js) | Schema-first design, migrations, type-safe queries, `prisma studio`, relation modes |
| MongoDB | Document model, embedding vs referencing, aggregation pipeline, indexes, change streams |
| Redis Data Structures | Strings, Hashes, Lists, Sets, Sorted Sets, Streams — each structure's use cases |
| Redis Patterns | Cache-aside, write-through, TTL management, cache stampede prevention, pub/sub |
| Vector Databases | Embeddings, cosine similarity, `pgvector` extension, Pinecone namespaces — AI-ready backends |

## 🏆 Weeks 6–7 Project: Data Modeling Lab
- Use PostgreSQL for a small order or booking domain. Add primary/foreign keys, uniqueness and check constraints that encode real invariants.
- Write one multi-table query and inspect its plan with `EXPLAIN`; add an index only when you can explain the expected access pattern.
- Implement a transaction for a multi-step operation and demonstrate what happens when a step fails.
- Use one data-access library in your primary language and record how migrations are applied and reversed.
- Optional extension: choose Redis for a cache or queue use case, or MongoDB for a document-shaped use case. Do not add a database without a requirement it serves.
---

# 🔐 PHASE 5 — Authentication, Authorization & Security
**Week 8 (suggested)**

## Learning outcome

Explain your authentication and authorization boundaries, then exercise both allowed and denied access with a maintained library or identity provider.

## 🧠 Concepts to Master

| Topic Area | Concepts |
|-----------|----------|
| Auth Fundamentals | Authentication vs authorization, stateful vs stateless, cookie vs token trade-offs |
| Password Security | bcrypt/argon2 hashing, salt rounds, timing attacks, work factor tuning |
| JWT | Header/Payload/Signature structure, RS256 vs HS256, access + refresh token rotation pattern |
| JWT Security | `none` algorithm attack, weak secret bruteforce, missing expiry — learn attacks to prevent them |
| Sessions | Server-side sessions, Redis session store, CSRF with sessions, `SameSite`/`HttpOnly`/`Secure` flags |
| OAuth2 | Authorization Code + PKCE flow, Google/GitHub login, token exchange — client and provider side |
| RBAC | Role design, permission hierarchy, middleware guards, PostgreSQL Row-Level Security |
| OWASP Top 10 | Injection, XSS, broken auth, security misconfiguration, insecure deserialization — test your own API |
| API Security | CORS policy, input sanitization, SQL injection prevention, `helmet`, rate limiting |
| Secrets Management | `.env` files, AWS Secrets Manager, Vault basics, never committing secrets to git |

## 🏆 Week 8 Project: Authorization Review
- Add a protected feature to your API using a maintained framework library or identity provider. Avoid implementing password storage or token protocols from scratch.
- Write a short threat model: which users and resources exist, what actions are allowed, and which trust boundaries matter.
- Test both permitted and denied actions, including an authenticated user attempting to access another user's resource.
- Keep secrets out of source control and use the local secret/configuration guidance in the resources list.
- If you run a scanner, use an intentionally local test environment and triage findings against the application's actual exposure; a clean scan is not proof of security.
---

# 🧪 PHASE 6 — Testing, Logging & Production Engineering
**Week 9 (suggested)**

## Learning outcome

Test core success and failure paths, make logs useful for diagnosis, and demonstrate a repeatable local CI check.

## 🧠 Concepts to Master

| Topic Area | Concepts |
|-----------|----------|
| Unit Testing | pytest fixtures, parametrize, mocking, assertions, factory pattern for test data |
| Integration Testing | `httpx`/`TestClient` (FastAPI), `Supertest` (Express), testing against real DB, isolation |
| Test Architecture | Test pyramid, AAA pattern, test doubles (mocks/stubs/fakes), factory patterns |
| Coverage | `pytest-cov`, `c8`/Istanbul, coverage as a diagnostic, mutation testing basics |
| Structured Logging | Log levels (DEBUG/INFO/WARN/ERROR), JSON logging, request IDs, correlation IDs |
| Python Logging | `loguru` library, context binding, file rotation, aggregation pipeline setup |
| Node.js Logging | Structured logging with a maintained library; avoid logging credentials or full sensitive request bodies |
| Error Handling | HTTP error codes, global error handlers, custom error classes, async error propagation |
| API Documentation | FastAPI auto-docs, Swagger customization, ReDoc, documenting error responses |
| Code Quality | Type hints (Python), TypeScript strict mode, `ruff`/`ESLint`, `black`/`prettier` |

## 🏆 Week 9 Project: Failure-Oriented Test Pass
- Add tests around the API's most important user-visible contract: one success path, invalid input, not-found behavior and a dependency failure.
- Use deterministic fakes for unit tests and a disposable local database or service for integration behavior. Never point tests at production resources.
- Add structured logs with a request or correlation identifier, while excluding credentials and sensitive personal data.
- Run the repository's lint, type-check and test commands in CI. Treat coverage as a diagnostic signal; choose a merge threshold only when you can explain what it protects.
---

# 🚀 PHASE 7 — Advanced Backend: Caching, Real-Time & Background Jobs
**Week 10 (suggested)**

## Learning outcome

Choose one caching, real-time or background-job problem and demonstrate its freshness, retry, cancellation or reconnect behavior.

## 🧠 Concepts to Master

| Topic Area | Concepts |
|-----------|----------|
| Redis Caching | Cache-aside, write-through, TTL strategies, stampede prevention, cache warming |
| Cache Invalidation | Event-driven invalidation, tag-based, versioned keys — "hardest problem in CS" |
| WebSockets | WS protocol, bidirectional communication, rooms, broadcasting, reconnection logic |
| Socket.IO | Namespaces, rooms, acknowledgments, middleware, Redis adapter for horizontal scaling |
| FastAPI WebSockets | WebSocket endpoint, connection manager, pub/sub with Redis for multi-server support |
| Server-Sent Events | One-way streaming, use cases: live feeds, progress bars, AI response streaming |
| Background Jobs | Celery (Python): tasks, priorities, retries, chord, chain. BullMQ (Node.js): workers, flows |
| Pagination | Cursor-based vs offset, keyset pagination, consistency guarantees at scale |
| Rate Limiting | Token bucket, leaky bucket, fixed/sliding window — Redis implementations |
| API Versioning | URL versioning (`/v1/`), header versioning, deprecation strategy, backward compatibility |

## 🏆 Week 10 Project: One Asynchronous Workload
- Choose one feature: a background report job, a live update feed, or a cache for a measured expensive read.
- Define the behavior when work is slow, retried, cancelled, stale or disconnected, as applicable to your choice.
- Implement only the infrastructure needed for that behavior. For example, use one queue and show retry plus duplicate handling, or use one WebSocket endpoint and show reconnect behavior.
- Measure with a small, repeatable workload and document the environment and observed limits; avoid arbitrary concurrency targets.
---

# 📨 PHASE 8 — Event-Driven Architecture & Message Queues
**Week 11 (suggested)**

## Learning outcome

Trace one message through a broker-backed workflow and show how duplicate delivery and failed processing are handled.

## 🧠 Concepts to Master

| Topic Area | Concepts |
|-----------|----------|
| Message Queue Fundamentals | Producer/consumer, at-most-once vs at-least-once vs exactly-once delivery |
| Apache Kafka | Topics, partitions, offsets, consumer groups, lag, replication factor, ISR |
| Kafka Patterns | Fan-out, event sourcing, CQRS, saga pattern, dead letter queue, schema registry |
| Kafka Producers | `confluent-kafka-python`, `kafkajs`, message key routing, compression codecs |
| Kafka Consumers | Poll loop, offset commit strategies, rebalancing, idempotent consumer patterns |
| RabbitMQ | Exchanges (direct/topic/fanout), queues, bindings, acknowledgments, DLX, prefetch |
| BullMQ | Redis-backed jobs, workers, sandboxed processors, flows, events, monitoring dashboard |
| Event Design | Event schemas, versioning, CloudEvents spec, event catalog, event storming |
| Observability | Consumer lag monitoring, queue depth alerts, DLQ monitoring, Kafka UI |
| When to Use What | Kafka vs RabbitMQ vs BullMQ vs Redis Streams — trade-offs for each workload |

## 🏆 Week 11 Project: Reliable Message Consumer
- Choose one broker that you can run locally and send a small domain event through a producer and consumer.
- Make the consumer idempotent so a repeated delivery does not repeat the business effect.
- Demonstrate one failed message, a bounded retry policy and a dead-letter or manual recovery path supported by the chosen broker.
- Version the event contract and document what happens when an older consumer receives a newer optional field.
- Add a basic health or lag signal if your setup exposes one. A second broker is an optional comparison, not a parallel rebuild.
---

# 🏗️ PHASE 9 — System Design, Architecture & Scalability
**Weeks 12–13 (suggested)**

## Learning outcome

Design one system from stated requirements, identify its important bottlenecks and failure modes, and prototype one high-risk assumption.

## 🧠 Concepts to Master

| Topic Area | Concepts |
|-----------|----------|
| Scalability | Horizontal vs vertical scaling, load balancing algorithms, stateless service design |
| CAP Theorem | Consistency, Availability, Partition tolerance — which systems sacrifice which (AP vs CP) |
| Database Scaling | Read replicas, sharding strategies (range/hash/geographic), connection pooling |
| Caching Architecture | CDN → application → query cache — multi-layer cache hierarchy |
| Load Balancing | L4 vs L7, round-robin, least connections, consistent hashing, sticky sessions |
| Microservices | Service decomposition, API gateway, service discovery, service mesh basics |
| Reliability | Circuit breakers, retries with exponential backoff, timeouts, bulkhead, graceful degradation |
| Design Patterns | CQRS, event sourcing, saga, strangler fig, sidecar — when and why for each |
| Interview Framework | Requirements, capacity estimation, API design, component design, deep dive |
| Real Systems | URL shortener, Twitter feed, WhatsApp, YouTube, Uber, Rate Limiter, Notification System |

## 🏆 Weeks 12–13 Project: One System Design Case Study
Choose one system from the list above, or use a problem relevant to your own work. State the users, core requirements and a plausible workload before selecting components.

Deliver:
- A readable architecture sketch and one important API or event contract.
- A rough capacity estimate with assumptions and units; precision matters less than explaining the estimate.
- Two meaningful failure scenarios, the expected behavior and the trade-offs you accepted.
- A small prototype of the riskiest part, such as key generation, feed fan-out or retry behavior.
- A short decision record that distinguishes what you measured from what you assumed.
---

# 🐳 PHASE 10 — DevOps, Cloud & Production Infrastructure
**Week 14 (suggested)**

## Learning outcome

Package and run the service reproducibly, explain its configuration and health checks, and document a safe rollback or recovery step.

## 🧠 Concepts to Master

| Topic Area | Concepts |
|-----------|----------|
| Linux Fundamentals | File system, permissions, processes, `systemd`, networking commands, bash scripting |
| Docker | Dockerfile best practices, multi-stage builds, layers/cache, networking, volumes |
| Docker Compose | Multi-service apps, health checks, environment variables, named networks, secrets |
| Kubernetes Basics | Pods, Deployments, Services, ConfigMaps, Secrets, Ingress, HPA |
| CI/CD | GitHub Actions workflows, job matrices, secrets, caching, deploy on merge, test gates |
| Cloud Deployment | Render, Railway, AWS EC2/ECS, ELB, RDS, ElastiCache, S3 — core services |
| Nginx | Reverse proxy, load balancing, SSL termination, rate limiting, WebSocket proxying |
| Monitoring | Prometheus metrics, Grafana dashboards, alerting rules, Loki for logs |
| Observability | Three pillars: logs, metrics, traces. OpenTelemetry distributed tracing basics |
| Infrastructure as Code | Terraform basics — managing infrastructure reproducibly |

## 🏆 Week 14 Project: Reproducible Deployment
- Package your primary service in a multi-stage image and explain which build artifacts are needed at runtime.
- Add a Compose setup for the service and only its required dependencies; document configuration, readiness and persistent data.
- Add CI for linting, type checking, focused tests and an image build. Publish or deploy only if that is useful for your goal.
- Treat Kubernetes as an optional orchestration extension after the Compose workflow is reproducible locally.
- Define one useful service-level signal and an alert or recovery action based on an explicit user impact or service objective. Derive thresholds from the workload instead of copying arbitrary values.
---

# 🤖 PHASE 11 — AI/LLM Backend Integration & AI Engineering
**Week 15 (suggested)**

## Learning outcome

Build a bounded model-backed feature, evaluate its outputs against representative cases, and explain its privacy, cost and failure controls.

## 🧠 Concepts to Master

| Topic Area | Concepts |
|-----------|----------|
| LLM Fundamentals | Tokens, context windows, temperature, system prompts, completion vs chat APIs, model selection |
| API Integration | OpenAI, Anthropic, Google APIs — chat completions, function calling, streaming, embeddings |
| Application libraries (optional) | Learn an orchestration library only when it solves a real integration need; understand provider calls, state and failure behavior first |
| RAG Pipeline | Document loading, text chunking strategies, embedding models, similarity search, reranking |
| Vector Databases | `pgvector` (PostgreSQL), Pinecone, Chroma, FAISS — indexes, namespaces, metadata filtering |
| AI Backend Patterns | Rate limits, cost accounting, streaming, cancellation, and cache authorization/freshness boundaries |
| Agent workflow libraries (optional) | State, conditional steps and human approval; add multi-agent orchestration only if requirements justify it |
| Production AI | Prompt-injection risk reduction, output validation, privacy-aware tracing and explicit tool permissions |
| AI Agents | Tool use, function calling, ReAct pattern, planning agents, MCP (Model Context Protocol) |
| LLMOps | Evaluation frameworks, prompt versioning, A/B testing prompts, cost monitoring |

## 🏆 Week 15 Project: Bounded Document Search
- Index a small, non-sensitive document set and build an endpoint that returns an answer with the retrieved source passages.
- Create a small evaluation set with expected supporting documents. Inspect retrieval misses and unsupported answers before tuning chunking or ranking.
- Add streaming or cancellation if it improves the client experience; test disconnect and provider timeout behavior.
- Use an explicit server-side model allowlist, authentication and per-user limits. Never accept provider credentials from clients or expose an unrestricted shell/Python tool.
- Treat prompt-injection defenses as risk reduction, not a guarantee. Keep retrieved text untrusted, constrain tools, validate outputs and require confirmation for consequential actions.
- Record representative latency, token/cost estimates and quality failures. Cache only if you can preserve tenant authorization and freshness.
---

# 💼 PHASE 12 — Portfolio, Career & Interview Preparation
**Week 16 (suggested)**

## 🏗️ Capstone Menu
Choose one project that matches your learning goal: a small authenticated API, an order workflow, a real-time feature, a system-design prototype or a bounded AI search feature. Build it deeply enough to explain its constraints; do not attempt to ship every option.

A useful capstone includes:
- A README with purpose, prerequisites, setup, run, test and reset instructions.
- A diagram or written architecture sketch, plus the most important data or API contract.
- Tests for the core success path and meaningful failure cases.
- A short explanation of security boundaries, operational assumptions and known limitations.
- Reproducible local execution. A public deployment is optional and should fit your privacy and budget constraints.

## 🏆 Week 16 Review
- Make the selected project reproducible and easy to review; include evidence for the decisions you made.
- If interviewing is a goal, practice explaining one design and revisit DSA problems you previously found difficult.
- Optional career work: resume, portfolio, article or mock interview. Choose only the activities that serve your next step.
---
