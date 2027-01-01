# Learn Backend

A hands-on backend engineering course in Node.js. You learn by making failing tests pass: **62 lessons** (plus 45 in **Python** and 42 in **Go**), **17 projects** (a WebSocket server, a DNS server, a Redis-compatible server, an auth service, a matching engine, a scripting language and more), deep-dive guides, system design write-ups, a curated learning-resources library and cheat sheets. No dependencies, no frameworks to install, no videos.

```bash
git clone https://github.com/chandrakantdubey/learn-backend.git
cd learn-backend
npm run list                 # all lessons
npm run check -- 01.01       # run lesson 01.01's tests, then edit its exercise.mjs
npm run progress             # see what you have completed
npm run projects             # all projects
npm run project -- redis-server
```

Requires Node.js 22.13 or newer (Python 3.11+ and Go 1.22+ only for their tracks). See [getting started](docs/getting-started.md).

## How it works

**Lessons** are short and focused. Each folder has a `README.md` (the concept and the rules), an `exercise.mjs` with TODOs, a `test.mjs` that grades it, and a `solution.mjs` to compare against. You implement the real thing, not a toy: a router, a JWT verifier, a token bucket, a transaction wrapper, a circuit breaker, a Prometheus exporter.

**Projects** are larger. Each has a README with the background (byte layouts, protocol rules, state machines), an exact contract, an acceptance suite, a `starter/` to edit and a `reference/` solution to read after you have tried.

## Lessons

| # | Module | You build |
|---|---|---|
| [01](lessons/01-javascript) | JavaScript for backend | data reshaping helpers, an error model, safe JSON handling, memoization |
| [02](lessons/02-async) | Async | timeouts, bounded concurrency, retry with backoff, cancellation, event loop prediction |
| [03](lessons/03-node) | Node.js runtime | env config loader, atomic file writes, stream line parser, event emitter, TCP framing |
| [04](lessons/04-http) | HTTP | request parser, raw server, router, body reader, middleware, a mini web framework, ETags and negotiation |
| [05](lessons/05-api-design) | API design | validation, cursor pagination, safe filtering and sorting, idempotency keys, rate limiting, merge patch with optimistic locking |
| [06](lessons/06-databases) | Databases (SQLite) | queries, joins, aggregation, constraints, repository layer and SQL injection, transactions, indexes and `EXPLAIN`, migrations |
| [07](lessons/07-security) | Security | password hashing, cookies and sessions, JWT, authorization, SSRF and path traversal guards, CORS and CSRF, signed webhooks |
| [08](lessons/08-testing) | Testing | mutation-style test writing, dependency injection and saga compensation |
| [09](lessons/09-reliability) | Reliability | job queue with dead letters, circuit breaker, LRU cache with single-flight, graceful shutdown, outbox and inbox |
| [10](lessons/10-operations) | Operations | structured logging with redaction, metrics, health checks |
| [11](lessons/11-distributed) | Distributed systems | consistent hashing, Bloom filter, Lamport and vector clocks, CRDTs |
| [12](lessons/12-performance) | Performance | latency percentiles and histograms, Little's law and queueing math |
| [13](lessons/13-ai) | AI backends | vector search, text chunking for RAG, the tool-call agent loop, an evaluation harness |

## Python and Go

The core service building blocks are also available in [Python](tracks/python) and [Go](tracks/go), with the same tests-first workflow and standard library only: routing, validation, signed tokens, token bucket, LRU cache, retry with backoff, idempotency keys, circuit breaker, cursor pagination, bounded concurrency, consistent hashing, Bloom filters, logical clocks, latency percentiles, signed webhooks, an HTTP parser, binary framing, a job queue with dead letters, configuration, middleware, ETags, merge patch, authorization, SSRF guards, structured logging, Prometheus metrics, health checks, single-flight, PBKDF2 password hashing, cookies, the outbox pattern, cancellation, event emitters, graceful shutdown, a migration runner, a JSON HTTP API, vector search, chunking, a tool-call loop and an eval harness. See [tracks/README.md](tracks/README.md), the [Python lessons](tracks/python/README.md), the [Go lessons](tracks/go/README.md) and the [Python and Go resources](docs/learning-resources/python-and-go.md). Python also has three SQL lessons on `sqlite3`.

```bash
npm run py -- check 01   # Python 3.11+
npm run go -- check 01   # Go 1.22+
```

## Projects

Details, prerequisites and time estimates are in [docs/projects.md](docs/projects.md).

**Protocols from raw bytes**

| Project | You build |
|---|---|
| [websocket-server](projects/websocket-server/README.md) | RFC 6455 handshake, frame codec, fragmentation, close handshake, a chat server |
| [redis-server](projects/redis-server/README.md) | RESP parser and a Redis-compatible server with strings, lists, hashes and TTLs |
| [dns-server](projects/dns-server/README.md) | DNS codec with name compression and an authoritative UDP server |
| [smtp-mail](projects/smtp-mail/README.md) | MIME builder, a raw SMTP client and a retry queue |
| [llm-client](projects/llm-client/README.md) | SSE parser, streaming chat client, tool-calling agent loop, structured output with repair |
| [reverse-proxy](projects/reverse-proxy/README.md) | load-balancing proxy with health ejection, retries and streaming |

**SaaS building blocks**

| Project | You build |
|---|---|
| [auth-service](projects/auth-service/README.md) | sign-up, email verification, lockout, refresh-token rotation, password reset, TOTP 2FA, API keys, organizations and roles |
| [billing](projects/billing/README.md) | subscriptions, trials, proration, account credit, dunning |
| [reservation-api](projects/reservation-api/README.md) | oversell-proof, idempotent inventory API |
| [cron-scheduler](projects/cron-scheduler/README.md) | cron parser, next-run calculation, overlap-safe scheduler |

**Data systems**

| Project | You build |
|---|---|
| [raft-consensus](projects/raft-consensus/README.md) | leader election, log replication and persistence, tested on a simulated cluster with crashes and partitions |
| [kv-store](projects/kv-store/README.md) | append-only key-value database with checksums, crash recovery and compaction |
| [mini-git](projects/mini-git/README.md) | content-addressable object store that real Git can read |
| [search-engine](projects/search-engine/README.md) | inverted index, BM25 ranking, phrase and boolean queries, snippets |
| [order-book](projects/order-book/README.md) | stock exchange matching engine, funds ledger, candlesticks |

**Languages and games**

| Project | You build |
|---|---|
| [interpreter](projects/interpreter/README.md) | a scripting language with closures and sandbox limits |
| [multiplayer-game](projects/multiplayer-game/README.md) | authoritative, deterministic game server with snapshots and interest management |

## Guides and cheat sheets

- [Deep-dive guides](guides/README.md): [HTTP contracts](guides/http-and-api-contracts.md), [data and transactions](guides/data-and-transactions.md), [identity and authorization](guides/identity-and-authorization.md), [async work and messaging](guides/async-work-and-messaging.md), [testing and operations](guides/testing-observability-operations.md), and long references for the [Node.js runtime](guides/node-runtime-guide.md), the [raw HTTP server](guides/node-http-server-guide.md) and [Express in production](guides/express-production-guide.md).
- Cheat sheets: [HTTP status codes](docs/cheatsheets/http-status-codes.md), [SQL](docs/cheatsheets/sql.md), [Node.js CLI](docs/cheatsheets/node-cli.md), [curl](docs/cheatsheets/curl.md), [bytes, TCP and UDP](docs/cheatsheets/tcp-udp-bytes.md).
- [Architecture write-ups](docs/architecture/README.md): twelve worked system designs (including a RAG system and an LLM gateway) and an estimation primer. [Learning resources](docs/learning-resources/README.md): books, talks and documentation by topic. [Templates](docs/templates/design-doc.md) for design docs, ADRs, runbooks and postmortems. [Interactive practice](docs/learning-resources/interactive-practice.md) (SQL, Python, Node.js, Go, AI), [AI engineering](docs/learning-resources/ai-engineering.md) and [frameworks](docs/learning-resources/frameworks.md) resources. To add a language or framework, see [docs/adding-a-language.md](docs/adding-a-language.md).
- More guides: [AI backends](guides/ai-backends.md), [distributed systems](guides/distributed-systems.md), [scalability and caching](guides/scalability-and-caching.md), [storage engines](guides/storage-engines.md), [resilience patterns](guides/resilience-patterns.md), [observability and SLOs](guides/observability-and-slos.md), [delivery and migrations](guides/delivery-and-migrations.md), [multi-tenancy and security](guides/multi-tenancy-and-security-architecture.md), [performance engineering](guides/performance-engineering.md), [engineering practice](guides/engineering-practice.md).
- [Study plan](docs/study-plan.md) with a suggested pace, and [resources](docs/resources.md) (RFCs, official documentation, free books).

## Repository layout

```text
lessons/      62 lessons in 13 modules
tracks/       language tracks (Python, Go; template for more), each with a track.json
projects/     17 projects, each with starter, reference solution and acceptance tests
guides/       18 deep-dive guides and Node.js references
docs/         getting started, study plan, project index, cheat sheets,
              architecture/ (system design write-ups), learning-resources/ (curated links by topic), templates/ (design doc, ADR, runbook, postmortem)
tools/        lesson and project runner, maintainer checks
```

## Roadmap

What is intentionally left for later, and where to help, is in [ROADMAP.md](ROADMAP.md).

## Contributing and license

See [CONTRIBUTING.md](CONTRIBUTING.md). `npm run verify` checks that every lesson solution passes, every starter fails, every project reference passes its suite while its starter fails, and every relative Markdown link resolves. Released under the [MIT License](LICENSE).
