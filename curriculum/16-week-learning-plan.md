# Backend Engineering Learning Plan

A 16-week example sequence for learning backend engineering through concepts, implementation and progressively larger projects. It assumes basic programming familiarity; adjust the pace to your starting point. The week labels are planning aids, not readiness guarantees.

## How to use this curriculum

- Choose Python or TypeScript as your primary implementation language, then use the second language for comparison where useful.
- Keep daily algorithms practice optional and sustainable; prioritize understanding, spaced review and project work over arbitrary quotas.
- Build each milestone in a separate project and record the design, tests, failure behavior and operational evidence.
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
**Weeks 1–2 · ~70–90 hrs**

## Learning outcome

Implement the ideas in this phase, test normal and failure behavior, and explain the trade-offs before moving on.

## 🧠 Concepts to Master

| Topic Area | Concepts |
|-----------|----------|
| Python Core | Variables, data types, control flow, functions, list/dict comprehensions, generators, decorators, context managers |
| Python OOP | Classes, inheritance, dunder methods, `@property`, abstract classes, `dataclasses`, Pydantic models |
| Python Async | `asyncio`, `async/await`, event loop, coroutines, `asyncio.gather`, `aiohttp` — essential for FastAPI |
| JavaScript Core | `var/let/const`, closures, scope chains, `this` keyword, `call/apply/bind`, prototypes, ES6+ |
| JS Async | Callbacks → Promises → `async/await`, `Promise.all/race/allSettled`, microtask queue internals |
| JS Event Loop | Call stack, Web APIs, callback queue, microtask queue, macrotasks — most asked JS interview topic |
| Node.js Runtime | V8 engine, libuv, non-blocking I/O, single-threaded concurrency, global objects, module system |
| Node.js Core Modules | `http`, `fs`, `path`, `crypto`, `stream`, `events`, `process`, `child_process`, `Buffer`, `os` |
| C Fundamentals | Memory model, stack vs heap, pointers, compilation pipeline — CS50 weeks 1–2 only |
| Tooling | `nvm`, `pyenv`, `npm`, `pip`, `virtualenv`, VSCode, Git basics, `.env` files, `black`/`prettier` |

## 🏆 Weeks 1–2 Capstone Project: Dual-Runtime Foundations
- **Python**: CLI task manager with OOP — `Task` class, `TaskManager`, JSON persistence, `argparse`, type hints, `dataclasses`
- **Python**: Add async file operations using `asyncio` — demonstrate async context manager and generators
- **JavaScript**: Rebuild the same task manager in Node.js — ES6 classes, async file I/O (`fs/promises`), CLI with `process.argv`
- **Node.js**: Build a custom `EventEmitter` from scratch — `on()`, `emit()`, `once()`, `removeListener()`
- **Node.js**: Build a `Readable` stream that yields file lines lazily — understand backpressure handling
- **Both**: Write comprehensive tests (pytest for Python, Jest for JS)
- **README**: 500-word comparison of Python's `asyncio` vs Node.js event loop — explain the architectural differences
- **DSA**: Complete 25 LeetCode Easy problems in Python AND 25 in JavaScript (arrays, hashmaps, two pointers)

---

# ⚡ PHASE 1 — Data Structures, Algorithms & CS Foundations
**Weeks 2–3 (continue 2 problems/day for all 16 weeks) · ~40–50 hrs initial**

## Learning outcome

Implement the ideas in this phase, test normal and failure behavior, and explain the trade-offs before moving on.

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

## 🏆 Phase 1 DSA Milestone (Ongoing — Never Stop)
- **NeetCode 150**: Aim to finish by Week 10. Do 3–4 problems per day minimum
- **Pattern sequence**: Arrays + Two Pointers (Wk 1–2) → Hash Maps + Stacks (Wk 3–4) → Trees (Wk 5–6) → Graphs + Heaps (Wk 7+)
- **Dual language**: Write BOTH Python and JS solutions for every problem — builds language fluency under pressure
- **Template**: For every problem document: approach, time complexity, space complexity, pattern name, edge cases
- **Mock interviews**: After Week 6, do one timed 45-min mock interview per week on [Pramp](https://www.pramp.com/) or [interviewing.io](https://interviewing.io/)
- **Anti-pattern**: Never look at solutions before genuinely trying for 20–30 minutes. Tutorial hell kills DSA growth

---

# 🌐 PHASE 2 — How the Internet Works: HTTP, Networking & Protocols
**Week 3 · ~25–35 hrs**

## Learning outcome

Implement the ideas in this phase, test normal and failure behavior, and explain the trade-offs before moving on.

## 🧠 Concepts to Master

| Topic Area | Concepts |
|-----------|----------|
| The Internet | DNS resolution, IP addressing, TCP 3-way handshake, UDP vs TCP, ports, subnets |
| HTTP/1.1 | Request-response cycle, headers, methods, idempotency, body parsing |
| HTTP Status Codes | 2xx success, 3xx redirect, 4xx client error, 5xx server error — when to use each |
| HTTP/2 & HTTP/3 | Multiplexing, server push, QUIC protocol, header compression — why it matters |
| REST Constraints | Stateless, uniform interface, resource-based URLs, Richardson Maturity Model |
| Request/Response | Body parsing (JSON/form/multipart), content negotiation, `ETag`, `Cache-Control` |
| TLS & HTTPS | SSL/TLS 1.3 handshake, certificates, HSTS, why HTTPS is mandatory everywhere |
| WebSockets & SSE | WS handshake, full-duplex, Server-Sent Events — when to use vs polling |
| Raw Servers | HTTP servers without frameworks in Python (`socket`) and Node.js (`http` module) |
| API Testing | `curl`, Postman, Hoppscotch — reading raw request/response headers |

## 🏆 Week 3 Project: Raw HTTP Server + REST Explorer
- **Python**: Multi-threaded HTTP server using ONLY `socket` module — handle GET/POST, headers, JSON, status codes
- **Node.js**: Same server using ONLY built-in `http` module — no Express, no external packages
- **Both**: Manual routing, JSON body parsing, proper `Content-Type` headers, working CORS headers
- **Static server**: Serve HTML/CSS/JS from a `/public` directory in both implementations
- **Test script**: `curl` commands that test every endpoint with different methods and headers
- **Reflection**: README explaining what Express.js is abstracting — what did you just build from scratch?

---

---

# ⚙️ PHASE 3 — Backend Frameworks: FastAPI, Express & NestJS
**Weeks 4–5 · ~55–70 hrs**

## Learning outcome

Implement the ideas in this phase, test normal and failure behavior, and explain the trade-offs before moving on.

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

## 🏆 Weeks 4–5 Project: Dual-Framework Production Blog API
- **Python/FastAPI**: Blog API — Users, Posts, Comments, Tags with PostgreSQL and proper Alembic migrations
- **Node.js/Express**: Same API with feature parity — compare code structure, DX, and performance
- **Validation**: Pydantic v2 (Python) + Zod (Node.js) — no unvalidated inputs ever reach your handlers
- **Middleware**: Custom error handling, request logging (request ID, duration, method, path, status)
- **Auth**: JWT middleware protecting write endpoints (preview of Phase 5)
- **Docs**: Auto-generated Swagger at `/docs` — all request/response schemas documented
- **NestJS**: Rebuild just the Posts CRUD in NestJS — experience the TypeScript + decorators DX difference
- **Tests**: Integration tests for all endpoints. 80%+ coverage on both
- **Deploy**: Both APIs on Render/Railway. Share live URLs in README

---

# 🗄️ PHASE 4 — Databases, Data Modeling & the Data Layer
**Weeks 6–7 · ~55–70 hrs**

## Learning outcome

Implement the ideas in this phase, test normal and failure behavior, and explain the trade-offs before moving on.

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

## 🏆 Weeks 6–7 Project: Multi-Database E-commerce Backend
- **PostgreSQL**: Products, Users, Orders, OrderItems, Reviews — proper FK constraints, unique indexes, check constraints
- **Complex SQL**: CTE for top-selling products per category, window function for order rankings, transaction for order creation
- **MongoDB**: Same product catalog as documents — embed reviews, reference users. Write aggregation pipeline for analytics
- **Redis**: Cache product listings (60s TTL), session storage, shopping cart as Hash, rate limiting with Sorted Sets
- **SQLAlchemy async** (Python): Full async ORM with Alembic migrations, relationship loading strategies
- **Prisma** (Node.js): Type-safe PostgreSQL access. Compare DX with SQLAlchemy side by side
- **EXPLAIN ANALYZE**: Run on 3 queries. Add indexes. Document before/after query time
- **pgvector**: Add product `embedding` column. Implement basic "similar products" semantic search endpoint

---

---

# 🔐 PHASE 5 — Authentication, Authorization & Security
**Week 8 · ~35–45 hrs**

## Learning outcome

Implement the ideas in this phase, test normal and failure behavior, and explain the trade-offs before moving on.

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

## 🏆 Week 8 Project: Production Auth Microservice
- **FastAPI**: Standalone auth service — `/register` (Argon2), `/login` (JWT pair), `/refresh`, `/logout`, `/me`
- **Node.js**: Passport.js + JWT — same service in Node, understanding the strategy pattern
- **OAuth2**: Google login flow using Authlib (Python) — full authorization code + PKCE
- **RBAC**: 3 roles (admin, moderator, user) — route-level AND resource-level permission guards
- **Redis**: Access token blacklist for logout, refresh token rotation with `TTL`
- **Security audit**: Run OWASP ZAP against your API. Fix all HIGH and MEDIUM findings
- **Rate limiting**: 5 login attempts/minute/IP using sliding window algorithm in Redis
- **Secrets policy**: All secrets in `.env`, documented rotation procedure in README

---

# 🧪 PHASE 6 — Testing, Logging & Production Engineering
**Week 9 · ~35–45 hrs**

## Learning outcome

Implement the ideas in this phase, test normal and failure behavior, and explain the trade-offs before moving on.

## 🧠 Concepts to Master

| Topic Area | Concepts |
|-----------|----------|
| Unit Testing | pytest fixtures, parametrize, mocking, assertions, factory pattern for test data |
| Integration Testing | `httpx`/`TestClient` (FastAPI), `Supertest` (Express), testing against real DB, isolation |
| Test Architecture | Test pyramid, AAA pattern, test doubles (mocks/stubs/fakes), factory patterns |
| Coverage | `pytest-cov`, `c8`/Istanbul, what 80%+ coverage means, mutation testing basics |
| Structured Logging | Log levels (DEBUG/INFO/WARN/ERROR), JSON logging, request IDs, correlation IDs |
| Python Logging | `loguru` library, context binding, file rotation, aggregation pipeline setup |
| Node.js Logging | Pino (fastest), Winston patterns, Morgan HTTP logging, request/response logging |
| Error Handling | HTTP error codes, global error handlers, custom error classes, async error propagation |
| API Documentation | FastAPI auto-docs, Swagger customization, ReDoc, documenting error responses |
| Code Quality | Type hints (Python), TypeScript strict mode, `ruff`/`ESLint`, `black`/`prettier` |

## 🏆 Week 9 Project: Test-Driven Production API
- Take your Phase 3 Blog API and add complete test suites — target 85%+ coverage
- **Python**: pytest with DB fixtures (setup/teardown), `TestClient`, `factory_boy` for test data, async testing
- **Node.js**: Jest + Supertest with `beforeAll/afterAll` DB setup, test factories, coverage report
- **Both**: Keep unit tests deterministic with fakes where useful; use local emulators, containers, or provider sandboxes for important integration contracts, never production resources.
- **Logging**: Structured JSON logging with request ID correlation — every request has a trace ID
- **Error handling**: Global exception handler returning `{error, code, message, trace_id}` JSON always
- **CI gate**: GitHub Actions runs tests on every push — merge blocked if coverage drops below 80%
- **Swagger**: Enhance docs with descriptions, examples, and all error response schemas

---

---

# 🚀 PHASE 7 — Advanced Backend: Caching, Real-Time & Background Jobs
**Week 10 · ~40–50 hrs**

## Learning outcome

Implement the ideas in this phase, test normal and failure behavior, and explain the trade-offs before moving on.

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

## 🏆 Week 10 Project: Real-Time Collaboration Platform
- **Socket.IO + Redis adapter**: Multi-server WebSocket rooms — when server A sends, server B clients receive
- **FastAPI WebSockets**: Same server in Python — compare latency and developer experience
- **Caching**: Cache-aside pattern for expensive DB queries. Event-driven invalidation when data changes
- **Background jobs**: Celery (Python) + BullMQ (Node.js) — email queue, thumbnail generation, report generation
- **Rate limiting**: Redis sliding window — 100 req/min per user, 20 WS connections per server
- **Pagination**: Cursor-based pagination on a feed with 100K+ items — measure vs offset with `EXPLAIN ANALYZE`
- **API versioning**: `/v1/` and `/v2/` running simultaneously. `/v2/` has a breaking schema change
- **Load test**: Use [k6](https://k6.io/) to send 1000 concurrent WebSocket connections. Document breaking points + fixes

---

# 📨 PHASE 8 — Event-Driven Architecture & Message Queues
**Week 11 · ~35–45 hrs**

## Learning outcome

Implement the ideas in this phase, test normal and failure behavior, and explain the trade-offs before moving on.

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

## 🏆 Week 11 Project: Event-Driven Order Processing System
- **Kafka topics**: `order-created`, `order-paid`, `order-shipped`, `order-delivered` — full lifecycle as events
- **Python consumer**: `inventory-service` consumes `order-created`, decrements stock, publishes `inventory-updated`
- **Node.js consumer**: `notification-service` consumes all events, sends appropriate email/push notifications
- **DLQ**: Failed events routed to `order-dlq`. Admin endpoint to inspect and replay DLQ messages
- **Consumer groups**: Multiple notification consumers in same group — only one processes each event
- **Schema**: Avro or JSON Schema for event contracts — prevents schema drift between producers
- **RabbitMQ**: Rebuild notification service with RabbitMQ fanout exchange — compare DX and trade-offs
- **Monitoring**: Kafka consumer lag dashboard. Alert if consumer group is >1000 messages behind

---

# 🏗️ PHASE 9 — System Design, Architecture & Scalability
**Weeks 12–13 · ~55–65 hrs**

## Learning outcome

Implement the ideas in this phase, test normal and failure behavior, and explain the trade-offs before moving on.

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

## 🏆 Weeks 12–13 Project: Design & Prototype 5 Systems

**Build these — don't just design them. Prototypes reveal what diagrams hide.**

1. **URL Shortener** — Hash collision handling, analytics, custom domains, 100M URLs. Build fully
2. **Rate Limiter Service** — 5 algorithms implemented in Python + Node.js. Redis-backed. Distributed
3. **Twitter/X Feed** — Fan-out on write vs read design doc, Redis caching prototype, celebrity problem
4. **Notification System** — Multi-channel (email/SMS/push), Kafka fan-out, template engine, delivery tracking
5. **File Storage (S3-like)** — Chunked uploads design, deduplication, CDN integration — architecture doc only

**Each system must have:**
- Architecture diagram (use [Excalidraw](https://excalidraw.com/) or [draw.io](https://app.diagrams.net/))
- API design
- Database schema
- Capacity estimates (QPS, storage, bandwidth)
- 3 failure scenarios and how your design handles each one
- Trade-off decisions documented in README

---

---

# 🐳 PHASE 10 — DevOps, Cloud & Production Infrastructure
**Week 14 · ~40–50 hrs**

## Learning outcome

Implement the ideas in this phase, test normal and failure behavior, and explain the trade-offs before moving on.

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

## 🏆 Week 14 Project: Full Production Deployment Stack
- **Dockerize**: Multi-stage Dockerfile for both FastAPI and Express apps. Final image under 200MB
- **Docker Compose**: `compose.yaml` with app + postgres + redis + nginx. One command to start all
- **GitHub Actions CI**: lint → test (80%+ coverage gate) → build Docker image → push to GHCR
- **GitHub Actions CD**: Auto-deploy to Render/Railway on successful merge to `main`
- **Nginx**: Reverse proxy to both Python and Node APIs. SSL termination. WebSocket proxy config
- **Kubernetes**: Deploy same stack to local `minikube` — Deployment, Service, ConfigMap, Ingress, HPA
- **Monitoring**: Prometheus scraping app metrics. Grafana dashboard with request rate, error rate, p99 latency
- **Alerts**: Slack/Discord alert if error rate > 5% or p99 latency > 2s for 5 consecutive minutes

---

# 🤖 PHASE 11 — AI/LLM Backend Integration & AI Engineering
**Week 15 · ~35–45 hrs**

## Learning outcome

Implement the ideas in this phase, test normal and failure behavior, and explain the trade-offs before moving on.

## 🧠 Concepts to Master

| Topic Area | Concepts |
|-----------|----------|
| LLM Fundamentals | Tokens, context windows, temperature, system prompts, completion vs chat APIs, model selection |
| API Integration | OpenAI, Anthropic, Google APIs — chat completions, function calling, streaming, embeddings |
| LangChain | Chains, prompts, memory, agents, tools, LCEL (LangChain Expression Language), callbacks |
| RAG Pipeline | Document loading, text chunking strategies, embedding models, similarity search, reranking |
| Vector Databases | `pgvector` (PostgreSQL), Pinecone, Chroma, FAISS — indexes, namespaces, metadata filtering |
| AI Backend Patterns | Semantic caching, rate limiting LLM calls, cost tracking, async streaming with FastAPI SSE |
| LangGraph | Stateful agents, conditional routing, human-in-the-loop, multi-agent orchestration |
| Production AI | Prompt injection defense, output validation with Pydantic, LangSmith observability |
| AI Agents | Tool use, function calling, ReAct pattern, planning agents, MCP (Model Context Protocol) |
| LLMOps | Evaluation frameworks, prompt versioning, A/B testing prompts, cost monitoring |

## 🏆 Week 15 Project: Production AI Search & Assistant API
- **RAG API**: FastAPI endpoint that indexes documents (PDF/text) into `pgvector`, answers questions with source citations
- **Chunking comparison**: Implement 3 strategies — fixed-size, semantic, recursive character. Measure retrieval quality
- **Streaming**: Async LLM responses via FastAPI `StreamingResponse` + SSE — users see tokens as they generate
- **Semantic cache**: Redis cache for similar queries (cosine similarity threshold) — reduce API costs significantly
- **Multi-model**: Support OpenAI + Anthropic. User selects model. Same interface, different backends
- **LangGraph agent**: Research agent with tools — web search, Python REPL, document search, calculator
- **Security**: Prompt injection protection, output content filtering, PII detection before DB storage
- **Observability**: LangSmith tracing on every LLM call — latency, token usage, cost dashboard

---

# 💼 PHASE 12 — Portfolio, Career & Interview Preparation
**Week 16 · ~50–60 hrs**

## 🏗️ The 5 Projects You Must Ship

| # | Project | Key Concepts Demonstrated | Stack |
|---|---------|--------------------------|-------|
| P1 | **Auth Microservice** | JWT+refresh, bcrypt, OAuth2 Google, RBAC, Redis blacklist, rate limiting, OWASP audit | FastAPI + PostgreSQL + Redis |
| P2 | **E-commerce REST API** | CRUD, file uploads, background jobs, 85%+ tests, Swagger, CI/CD, deployed | Node.js + MongoDB + BullMQ |
| P3 | **Real-Time Chat** | WebSockets, Redis pub/sub multi-server, Kafka event stream, cursor pagination | FastAPI + WebSockets + Kafka |
| P4 | **System Design Docs** | 5 designed systems: URL shortener + Rate Limiter built, 3 design documents | Python + Node + diagrams |
| P5 | **AI Search API** | RAG pipeline, pgvector, LangGraph agent, LangSmith observability, streaming | FastAPI + LangChain + pgvector |

**Every project must have:**
- Live deployed URL (Railway, Render, or cloud)
- README with: what it does, architecture diagram, key technical decisions, how to run locally
- Architecture diagram (Excalidraw or draw.io)
- Database schema diagram
- API documentation (Swagger / Postman collection)
- Clear list of what you'd improve with more time

## 🏆 Week 16 Final Sprint
- **Portfolio polish**: Clear README for every project. Architecture diagrams. Live URLs. Decision docs
- **System design mocks**: 2 timed 45-min sessions on Pramp or interviewing.io. Record. Watch back
- **DSA sprint**: Complete NeetCode 150 remaining problems. Aim for 120/150 minimum
- **GitHub profile**: Green squares, pinned repos, profile README with your stack and journey
- **Resume**: 1 page. Each project: what you built, key technical choices, measurable impact
- **Blog post**: Write about one technical challenge you solved — this gets you noticed in hiring
- **Network**: Comment on engineering blog posts. Answer Stack Overflow questions in your areas

---
