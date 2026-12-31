# Python and Go tracks

The same backend ideas as the Node.js lessons, written in Python and in Go. Each lesson has a README with the task, a starter file with stubs, a hidden-nothing test file, and a reference solution. Make the tests pass, then compare with the solution.

The lessons (42 in Go, 45 in Python) are the building blocks that appear in almost every service, chosen so you can compare idioms across languages.

| # | Lesson | Idea | Node.js version |
|---|---|---|---|
| 01 | Routing | path parameters, 404 versus 405, literal beats parameter | [04.03](../lessons/04-http/03-router/README.md) |
| 02 | Validation | all errors at once, stable error codes | [05.01](../lessons/05-api-design/01-input-validation/README.md) |
| 03 | Signed tokens | HMAC, expiry, constant-time comparison, `alg: none` | [07.03](../lessons/07-security/03-jwt-hs256/README.md) |
| 04 | Token bucket | burst plus average rate, injected clock | [05.05](../lessons/05-api-design/05-rate-limiting/README.md) |
| 05 | LRU cache with TTL | eviction, expiry, recency | [09.03](../lessons/09-reliability/03-lru-cache-single-flight/README.md) |
| 06 | Retry with backoff | exponential backoff, full jitter, injected sleep | [02.03](../lessons/02-async/03-retry-with-backoff/README.md) |
| 07 | Idempotency keys | replay, conflict, concurrent duplicates | [05.04](../lessons/05-api-design/04-idempotency/README.md) |
| 08 | Circuit breaker | closed, open, half-open, single probe | [09.02](../lessons/09-reliability/02-circuit-breaker/README.md) |
| 09 | Cursor pagination | keyset cursors, stable under inserts | [05.02](../lessons/05-api-design/02-pagination/README.md) |
| 10 | Bounded concurrency | worker pool, ordered results, first error | [02.02](../lessons/02-async/02-bounded-concurrency/README.md) |
| 11 | Consistent hashing | hash ring, virtual nodes, replica owners | [11.01](../lessons/11-distributed/01-consistent-hashing/README.md) |
| 12 | Bloom filter | bit array, optimal sizing, double hashing | [11.02](../lessons/11-distributed/02-bloom-filter/README.md) |
| 13 | Logical clocks | Lamport and vector clocks, concurrency detection | [11.03](../lessons/11-distributed/03-logical-clocks/README.md) |
| 14 | Latency percentiles | nearest rank, histograms, coordinated omission | [12.01](../lessons/12-performance/01-latency-percentiles/README.md) |
| 15 | Signed webhooks | HMAC with timestamp, replay window, key rotation | [07.07](../lessons/07-security/07-signed-webhooks/README.md) |
| 16 | HTTP request parser | incremental parsing, Content-Length, pipelining | [04.01](../lessons/04-http/01-http-messages/README.md) |
| 17 | Binary framing | length prefix, partial reads, size limits | [03.05](../lessons/03-node/05-binary-framing/README.md) |
| 18 | Job queue | visibility timeout, backoff, dead letters | [09.01](../lessons/09-reliability/01-job-queue/README.md) |
| 19 | Configuration from the environment | typed parsing, all problems at once | [03.01](../lessons/03-node/01-config-from-env/README.md) |
| 20 | Streaming line splitter | partial chunks, split UTF-8, size limit | [03.03](../lessons/03-node/03-streams/README.md) |
| 21 | Middleware composition | onion model, short-circuit, `next` once | [04.05](../lessons/04-http/05-middleware-compose/README.md) |
| 22 | ETags and conditional requests | `If-None-Match`, `If-Modified-Since`, 304 | [04.07](../lessons/04-http/07-negotiation-and-caching/README.md) |
| 23 | Safe filtering and sorting | allowlists, injection-proof query parsing | [05.03](../lessons/05-api-design/03-filtering-and-sorting/README.md) |
| 24 | JSON Merge Patch | RFC 7396, optimistic locking | [05.06](../lessons/05-api-design/06-merge-patch-and-versions/README.md) |
| 25 | Resource-level authorization | roles, ownership, tenant isolation | [07.04](../lessons/07-security/04-authorization/README.md) |
| 26 | Path traversal and SSRF guards | safe join, URL allowlists, private addresses | [07.05](../lessons/07-security/05-untrusted-input/README.md) |
| 27 | Structured logging | JSON lines, redaction, levels | [10.01](../lessons/10-operations/01-structured-logging/README.md) |
| 28 | Prometheus metrics | counters, gauges, histograms, text format | [10.02](../lessons/10-operations/02-prometheus-metrics/README.md) |
| 29 | Health checks | liveness, readiness, degraded | [10.03](../lessons/10-operations/03-health-checks/README.md) |
| 30 | Single-flight | stampede protection, shared results | [09.03](../lessons/09-reliability/03-lru-cache-single-flight/README.md) |
| 31 | Password hashing | PBKDF2 from HMAC, salts, rehash | [07.01](../lessons/07-security/01-password-hashing/README.md) |
| 32 | Cookies | parsing, `Set-Cookie` attributes, injection | [07.02](../lessons/07-security/02-cookies-and-sessions/README.md) |
| 33 | Outbox and inbox | transactional events, at-least-once, dedup | [09.05](../lessons/09-reliability/05-outbox-and-inbox/README.md) |
| 34 | Timeouts, cancellation and racing | deadlines, cancelling work, first success wins | [02.04](../lessons/02-async/04-cancellation/README.md) |
| 35 | Event emitter | listeners, `once`, snapshot semantics | [03.04](../lessons/03-node/04-event-emitter/README.md) |
| 36 | Graceful shutdown | in-flight tracking, drain deadline | [09.04](../lessons/09-reliability/04-graceful-shutdown/README.md) |
| 37 | Migration runner | ordering, validation, stop on failure | [06.08](../lessons/06-databases/08-migrations/README.md) |
| 38 | HTTP API handler | WSGI app (Python), `net/http` handler (Go), JSON errors | [04.06](../lessons/04-http/06-mini-framework/README.md) |
| 42 | Vector search | cosine similarity, top-k, filters before ranking (Go: 39) | [13.01](../lessons/13-ai/01-vector-search/README.md) |
| 43 | Text chunking | overlap, coverage, no pure-repeat tail (Go: 40) | [13.02](../lessons/13-ai/02-text-chunking/README.md) |
| 44 | Tool-call loop | validated tool calls, step limits, untrusted model output (Go: 41) | [13.03](../lessons/13-ai/03-tool-call-loop/README.md) |
| 45 | Eval harness | scorers, run comparison, release gate (Go: 42) | [13.04](../lessons/13-ai/04-eval-harness/README.md) |
| 39 to 41 | SQL queries, transactions and indexes (Python only) | parameters, constraints, atomic transfers, `EXPLAIN` | [06.05](../lessons/06-databases/05-repository-and-injection/README.md), [06.06](../lessons/06-databases/06-transactions/README.md), [06.07](../lessons/06-databases/07-indexes-and-explain/README.md) |

## Python

Python 3.11 or newer. Standard library only (`unittest`).

```bash
npm run py -- list          # all lessons
npm run py -- check 01      # run the tests for lesson 01
npm run py -- solution 01   # path to the reference solution
```

Or without npm: `cd tracks/python/01-routing && python3 -m unittest test_lesson.py`. Edit `exercise.py`. Set `SOLUTIONS=1` to run the same tests against `solution.py`.

## Go

Go 1.22 or newer. Standard library only (`testing`). Per-track lesson lists: [Python](python/README.md), [Go](go/README.md). Further reading: [Python and Go resources](../docs/learning-resources/python-and-go.md).

```bash
npm run go -- list
npm run go -- check 01
npm run go -- solution 01
```

Or without npm: `cd tracks/go/01-routing && go test .`. Edit `exercise.go`. The reference is `solution.go.txt`, kept out of the build so the starter compiles. To try it, copy it over `exercise.go`.

The concurrency lessons run with the race detector in `npm run verify` (`go test -race`). Run with `-race` yourself when you are done.

## Why these lessons

They cover the failure-prone parts of a service: input at the boundary, identity, load control, caching, partial failure and concurrency. The language changes the shape of the solution (Go returns errors and uses goroutines and channels, Python raises exceptions and uses `asyncio`), but the contract and the tests are the same.

For larger systems (a WebSocket server, a DNS server, a Raft node) use the [projects](../docs/projects.md). Their specifications describe byte formats and protocol rules, so you can build them in Python or Go as well, using the Node.js acceptance suites as a reference for what behavior to expect.
