# Learn Backend

A hands-on, open-source backend engineering course. The backend concepts are taught once, in a language-neutral [curriculum](curriculum/README.md), and practiced in **Node.js, Python and Go** with the same lesson ids. You learn by making failing tests pass: **62 Node.js lessons, 62 Python lessons and 55 Go lessons**, **17 projects** (a WebSocket server, a DNS server, a Redis-compatible server, an auth service, a Raft cluster, a matching engine, a scripting language and more), deep-dive guides, system design write-ups, a curated resource library and cheat sheets. Standard library only: nothing to install beyond the language.

```bash
git clone https://github.com/chandrakantdubey/learn-backend.git
cd learn-backend
npm run tracks               # the languages and their lesson counts
npm run check -- 04.03       # Node.js: run lesson 04.03's tests, then edit its exercise.mjs
npm run py -- check 04.03    # the same lesson in Python
npm run go -- check 04.03    # and in Go
npm run progress             # what you have finished (npm run py -- progress, npm run go -- progress)
npm run project -- redis-server
```

Requires Node.js 22.13 or newer for the tooling. Python 3.11+ and Go 1.22+ only for their tracks. See [getting started](docs/getting-started.md).

## How it works

**The handbook teaches, the lessons practice.** The [handbook](curriculum/README.md) explains each subject in depth: networking, HTTP, text and regular expressions, databases, security and more, with real captures, failure modes and runnable code in Node.js, Python and Go. Every language track then has the same modules and lesson ids: `04.03` is the router everywhere, so you can learn in one language and compare with another. Modules 01 to 03 are about the language itself (data and errors, async or concurrency, runtime and I/O), so each language teaches what is idiomatic for it.

**Lessons** are short and focused. Each folder has a `README.md` with the exact task, a starter file with TODOs, tests that grade it, and a reference solution. You implement the real thing, not a toy: a router, a JWT verifier, a token bucket, a transaction wrapper, a circuit breaker, a Prometheus exporter, an agent loop.

**Projects** are larger. Each has a language-neutral README with the background (byte layouts, protocol rules, state machines), an exact contract, and a folder per language (Node.js, Python, Go) with an acceptance suite, a `starter/` to edit and a `reference/` solution to read after you have tried.

*Figure: concepts are taught once in the curriculum and practiced in every language track with the same lesson ids. Projects and guides build on the lessons.*

```mermaid
flowchart LR
    CUR["curriculum/<br>one concept page per module"] --> NODE["tracks/node<br>62 lessons"]
    CUR --> PY["tracks/python<br>62 lessons"]
    CUR --> GO["tracks/go<br>55 lessons"]
    CUR -.-> NEW["tracks/your-language<br>add a track.json"]
    NODE --> PROJ["projects/<br>17 larger systems"]
    PY --> PROJ
    GO --> PROJ
    GUIDES["guides/ and docs/architecture/<br>mental models and system designs"] -.-> CUR
```

## Curriculum

| # | Module | You build | Node.js | Python | Go |
|---|---|---|---|---|---|
| 01 | Language for backend work | reshaping data, an error model, strict JSON, closures and caching | [JavaScript](tracks/node/01-javascript/README.md) | [Python](tracks/python/01-python/README.md) | [Go](tracks/go/01-go/README.md) |
| 02 | Async and concurrency | timeouts, cancellation, bounded concurrency, retry with backoff, and the language's concurrency model | [async](tracks/node/02-async/README.md) | [asyncio](tracks/python/02-async/README.md) | [goroutines](tracks/go/02-concurrency/README.md) |
| 03 | Runtime, files and I/O | config from the environment, atomic file writes, streams, event emitter, binary framing | [Node.js](tracks/node/03-node/README.md) | [Python](tracks/python/03-runtime/README.md) | [Go](tracks/go/03-runtime/README.md) |
| [04](curriculum/http/README.md) | HTTP | request parser, raw server, router, body reader, middleware, a mini framework, ETags | [04](tracks/node/04-http/README.md) | [04](tracks/python/04-http/README.md) | [04](tracks/go/04-http/README.md) |
| [05](curriculum/api-design/README.md) | API design | validation, cursor pagination, safe filtering and sorting, idempotency keys, rate limiting, merge patch | [05](tracks/node/05-api-design/README.md) | [05](tracks/python/05-api-design/README.md) | [05](tracks/go/05-api-design/README.md) |
| [06](curriculum/databases/README.md) | Databases (SQLite) | queries, joins, aggregation, constraints, injection, transactions, indexes and `EXPLAIN`, migrations | [06](tracks/node/06-databases/README.md) | [06](tracks/python/06-databases/README.md) | [06](tracks/go/06-databases/README.md) (migrations) |
| [07](curriculum/security/README.md) | Security | password hashing, cookies, signed tokens, authorization, SSRF and path traversal guards, CORS and CSRF, webhooks | [07](tracks/node/07-security/README.md) | [07](tracks/python/07-security/README.md) | [07](tracks/go/07-security/README.md) |
| [08](curriculum/testing/README.md) | Testing | mutation-style test writing, fakes and saga compensation | [08](tracks/node/08-testing/README.md) | [08](tracks/python/08-testing/README.md) | [08](tracks/go/08-testing/README.md) |
| [09](curriculum/reliability/README.md) | Reliability | job queue with dead letters, circuit breaker, LRU cache with single-flight, graceful shutdown, outbox and inbox | [09](tracks/node/09-reliability/README.md) | [09](tracks/python/09-reliability/README.md) | [09](tracks/go/09-reliability/README.md) |
| [10](curriculum/operations/README.md) | Operations | structured logging with redaction, Prometheus metrics, health checks | [10](tracks/node/10-operations/README.md) | [10](tracks/python/10-operations/README.md) | [10](tracks/go/10-operations/README.md) |
| [11](curriculum/distributed/README.md) | Distributed systems | consistent hashing, Bloom filter, Lamport and vector clocks, CRDTs | [11](tracks/node/11-distributed/README.md) | [11](tracks/python/11-distributed/README.md) | [11](tracks/go/11-distributed/README.md) |
| [12](curriculum/performance/README.md) | Performance | latency percentiles and histograms, Little's law and queueing math | [12](tracks/node/12-performance/README.md) | [12](tracks/python/12-performance/README.md) | [12](tracks/go/12-performance/README.md) |
| [13](curriculum/ai/README.md) | AI backends | vector search, chunking for RAG, the tool-call agent loop, an evaluation harness | [13](tracks/node/13-ai/README.md) | [13](tracks/python/13-ai/README.md) | [13](tracks/go/13-ai/README.md) |

The full topic-by-language table is in [curriculum/README.md](curriculum/README.md#coverage). Go has no SQL lessons (06.01 to 06.07) because its standard library has no database driver.

**More languages are welcome.** A language is a folder under `tracks/` with a `track.json`: the runner, `npm run verify`, the coverage tables and the website pick it up with no code changes. See [adding a language or framework](docs/adding-a-language.md).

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
curriculum/   shared concept pages, one per module, and the coverage table
tracks/       one folder per language (node/, python/, go/, _template/), each with a track.json
              and lessons in <NN-module>/<NN-topic>/
projects/     17 projects: a shared spec plus node/, python/ and go/ folders,
              each with starter, reference solution and acceptance tests
guides/       18 deep-dive guides and Node.js references
docs/         getting started, study plan, project index, cheat sheets,
              architecture/ (system design write-ups), learning-resources/ (curated links by topic), templates/ (design doc, ADR, runbook, postmortem)
tools/        track runner, project runner, coverage generator, site builder, maintainer checks
```

## Roadmap

What is intentionally left for later, and where to help, is in [ROADMAP.md](ROADMAP.md).

## Contributing and license

See [CONTRIBUTING.md](CONTRIBUTING.md). `npm run verify` checks that, in every language, every lesson solution passes and every starter fails, then that every project reference passes its suite while its starter fails, the coverage tables are current, and every relative Markdown link resolves. Released under the [MIT License](LICENSE).
