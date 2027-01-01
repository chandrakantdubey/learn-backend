# Curriculum

The course is organized around **backend concepts**, not languages. Each concept module is taught once here, in language-neutral terms, and practiced in every language track with the same lesson ids. Lesson `04.03` is the router in Node.js, Python and Go alike, so you can learn in one language and compare with another.

## How it fits together

| Layer | Where | What it holds |
|---|---|---|
| Shared concepts | `curriculum/` (this folder) | one page per module: what it teaches, the ideas that hold everywhere, where languages differ, and links to every lesson |
| Language tracks | [`tracks/<language>/`](../tracks/README.md) | the lessons: a README with the exact task, a starter, a reference solution and tests |
| Language-specific modules | `tracks/<language>/01-03` | the language itself: data, errors, JSON, closures (01), async or concurrency (02), runtime, files and I/O (03). Each language teaches what is idiomatic for it |
| Shared modules | `tracks/<language>/04-13` | the same topics and ids in every language |
| Projects | [`projects/`](../projects/) | larger systems with language-neutral specifications |
| Guides and design | [`guides/`](../guides/README.md), [`docs/architecture/`](../docs/architecture/README.md) | the mental models and trade-offs behind the lessons |

*Figure: modules 01 to 03 teach each language in its own idiom. Modules 04 to 13 are shared: the same topics and lesson ids in every track, described once on a concept page.*

```mermaid
flowchart TD
    subgraph PerLanguage["per language"]
        M1["01 language fundamentals"] --> M2["02 async or concurrency"] --> M3["03 runtime, files and I/O"]
    end
    subgraph Shared["shared, same ids everywhere"]
        M4["04 HTTP"] --> M5["05 API design"] --> M6["06 databases"] --> M7["07 security"]
        M7 --> M8["08 testing"] --> M9["09 reliability"] --> M10["10 operations"]
        M10 --> M11["11 distributed"] --> M12["12 performance"] --> M13["13 AI backends"]
    end
    M3 --> M4
    M13 --> P["projects"]
```

## Modules

| # | Module | Shared |
|---|---|---|
| 01 | Language fundamentals for backend work | no: per language |
| 02 | Async and concurrency | no: per language |
| 03 | Runtime, files and I/O | no: per language |
| 04 | [HTTP](04-http.md) | yes |
| 05 | [API design](05-api-design.md) | yes |
| 06 | [Databases](06-databases.md) | yes |
| 07 | [Security](07-security.md) | yes |
| 08 | [Testing](08-testing.md) | yes |
| 09 | [Reliability](09-reliability.md) | yes |
| 10 | [Operations](10-operations.md) | yes |
| 11 | [Distributed systems](11-distributed.md) | yes |
| 12 | [Performance](12-performance.md) | yes |
| 13 | [AI backends](13-ai.md) | yes |

## Coverage

This table is generated from the lessons on disk (`npm run coverage`) and checked by `npm run verify`.

<!-- generated:coverage -->
Lessons per language: Node.js 62, Python 62, Go 55. "not yet" marks a gap that a contributor can fill.

| Topic | Node.js | Python | Go |
|---|---|---|---|
| **[04 HTTP](04-http.md)** | | | |
| HTTP messages on the wire | [04.01](../tracks/node/04-http/01-http-messages/README.md) | [04.01](../tracks/python/04-http/01-http-messages/README.md) | [04.01](../tracks/go/04-http/01-http-messages/README.md) |
| A raw HTTP server | [04.02](../tracks/node/04-http/02-raw-server/README.md) | [04.02](../tracks/python/04-http/02-raw-server/README.md) | [04.02](../tracks/go/04-http/02-raw-server/README.md) |
| A router | [04.03](../tracks/node/04-http/03-router/README.md) | [04.03](../tracks/python/04-http/03-router/README.md) | [04.03](../tracks/go/04-http/03-router/README.md) |
| Reading a request body safely | [04.04](../tracks/node/04-http/04-request-body/README.md) | [04.04](../tracks/python/04-http/04-request-body/README.md) | [04.04](../tracks/go/04-http/04-request-body/README.md) |
| Middleware composition | [04.05](../tracks/node/04-http/05-middleware-compose/README.md) | [04.05](../tracks/python/04-http/05-middleware-compose/README.md) | [04.05](../tracks/go/04-http/05-middleware-compose/README.md) |
| Build a mini web framework | [04.06](../tracks/node/04-http/06-mini-framework/README.md) | [04.06](../tracks/python/04-http/06-mini-framework/README.md) | [04.06](../tracks/go/04-http/06-mini-framework/README.md) |
| Content negotiation, ETags and Cache-Control | [04.07](../tracks/node/04-http/07-negotiation-and-caching/README.md) | [04.07](../tracks/python/04-http/07-negotiation-and-caching/README.md) | [04.07](../tracks/go/04-http/07-negotiation-and-caching/README.md) |
| **[05 API design](05-api-design.md)** | | | |
| Input validation | [05.01](../tracks/node/05-api-design/01-input-validation/README.md) | [05.01](../tracks/python/05-api-design/01-input-validation/README.md) | [05.01](../tracks/go/05-api-design/01-input-validation/README.md) |
| Pagination | [05.02](../tracks/node/05-api-design/02-pagination/README.md) | [05.02](../tracks/python/05-api-design/02-pagination/README.md) | [05.02](../tracks/go/05-api-design/02-pagination/README.md) |
| Filtering and sorting safely | [05.03](../tracks/node/05-api-design/03-filtering-and-sorting/README.md) | [05.03](../tracks/python/05-api-design/03-filtering-and-sorting/README.md) | [05.03](../tracks/go/05-api-design/03-filtering-and-sorting/README.md) |
| Idempotency keys | [05.04](../tracks/node/05-api-design/04-idempotency/README.md) | [05.04](../tracks/python/05-api-design/04-idempotency/README.md) | [05.04](../tracks/go/05-api-design/04-idempotency/README.md) |
| Rate limiting with a token bucket | [05.05](../tracks/node/05-api-design/05-rate-limiting/README.md) | [05.05](../tracks/python/05-api-design/05-rate-limiting/README.md) | [05.05](../tracks/go/05-api-design/05-rate-limiting/README.md) |
| Partial updates and optimistic concurrency | [05.06](../tracks/node/05-api-design/06-merge-patch-and-versions/README.md) | [05.06](../tracks/python/05-api-design/06-merge-patch-and-versions/README.md) | [05.06](../tracks/go/05-api-design/06-merge-patch-and-versions/README.md) |
| **[06 Databases](06-databases.md)** | | | |
| SELECT, WHERE, ORDER BY, LIMIT | [06.01](../tracks/node/06-databases/01-select-filter-sort/README.md) | [06.01](../tracks/python/06-databases/01-select-filter-sort/README.md) | not yet |
| Joins | [06.02](../tracks/node/06-databases/02-joins/README.md) | [06.02](../tracks/python/06-databases/02-joins/README.md) | not yet |
| Aggregation: GROUP BY, HAVING, subqueries | [06.03](../tracks/node/06-databases/03-aggregation/README.md) | [06.03](../tracks/python/06-databases/03-aggregation/README.md) | not yet |
| Schema design and constraints | [06.04](../tracks/node/06-databases/04-schema-constraints/README.md) | [06.04](../tracks/python/06-databases/04-schema-constraints/README.md) | not yet |
| The repository layer and SQL injection | [06.05](../tracks/node/06-databases/05-repository-and-injection/README.md) | [06.05](../tracks/python/06-databases/05-repository-and-injection/README.md) | not yet |
| Transactions | [06.06](../tracks/node/06-databases/06-transactions/README.md) | [06.06](../tracks/python/06-databases/06-transactions/README.md) | not yet |
| Indexes and EXPLAIN | [06.07](../tracks/node/06-databases/07-indexes-and-explain/README.md) | [06.07](../tracks/python/06-databases/07-indexes-and-explain/README.md) | not yet |
| Schema migrations | [06.08](../tracks/node/06-databases/08-migrations/README.md) | [06.08](../tracks/python/06-databases/08-migrations/README.md) | [06.08](../tracks/go/06-databases/08-migrations/README.md) |
| **[07 Security](07-security.md)** | | | |
| Password hashing | [07.01](../tracks/node/07-security/01-password-hashing/README.md) | [07.01](../tracks/python/07-security/01-password-hashing/README.md) | [07.01](../tracks/go/07-security/01-password-hashing/README.md) |
| Cookies and server-side sessions | [07.02](../tracks/node/07-security/02-cookies-and-sessions/README.md) | [07.02](../tracks/python/07-security/02-cookies-and-sessions/README.md) | [07.02](../tracks/go/07-security/02-cookies-and-sessions/README.md) |
| Signed tokens (JWT, HS256) | [07.03](../tracks/node/07-security/03-jwt-hs256/README.md) | [07.03](../tracks/python/07-security/03-jwt-hs256/README.md) | [07.03](../tracks/go/07-security/03-jwt-hs256/README.md) |
| Authorization | [07.04](../tracks/node/07-security/04-authorization/README.md) | [07.04](../tracks/python/07-security/04-authorization/README.md) | [07.04](../tracks/go/07-security/04-authorization/README.md) |
| Defending against untrusted input | [07.05](../tracks/node/07-security/05-untrusted-input/README.md) | [07.05](../tracks/python/07-security/05-untrusted-input/README.md) | [07.05](../tracks/go/07-security/05-untrusted-input/README.md) |
| CORS, CSRF and security headers | [07.06](../tracks/node/07-security/06-cors-csrf-headers/README.md) | [07.06](../tracks/python/07-security/06-cors-csrf-headers/README.md) | [07.06](../tracks/go/07-security/06-cors-csrf-headers/README.md) |
| Signed webhooks | [07.07](../tracks/node/07-security/07-signed-webhooks/README.md) | [07.07](../tracks/python/07-security/07-signed-webhooks/README.md) | [07.07](../tracks/go/07-security/07-signed-webhooks/README.md) |
| **[08 Testing](08-testing.md)** | | | |
| Tests that catch bugs | [08.01](../tracks/node/08-testing/01-tests-that-catch-bugs/README.md) | [08.01](../tracks/python/08-testing/01-tests-that-catch-bugs/README.md) | [08.01](../tracks/go/08-testing/01-tests-that-catch-bugs/README.md) |
| Dependency injection, fakes and compensation | [08.02](../tracks/node/08-testing/02-fakes-and-compensation/README.md) | [08.02](../tracks/python/08-testing/02-fakes-and-compensation/README.md) | [08.02](../tracks/go/08-testing/02-fakes-and-compensation/README.md) |
| **[09 Reliability](09-reliability.md)** | | | |
| A job queue with retries and a dead-letter list | [09.01](../tracks/node/09-reliability/01-job-queue/README.md) | [09.01](../tracks/python/09-reliability/01-job-queue/README.md) | [09.01](../tracks/go/09-reliability/01-job-queue/README.md) |
| Circuit breaker | [09.02](../tracks/node/09-reliability/02-circuit-breaker/README.md) | [09.02](../tracks/python/09-reliability/02-circuit-breaker/README.md) | [09.02](../tracks/go/09-reliability/02-circuit-breaker/README.md) |
| LRU cache with TTL and single-flight loading | [09.03](../tracks/node/09-reliability/03-lru-cache-single-flight/README.md) | [09.03](../tracks/python/09-reliability/03-lru-cache-single-flight/README.md) | [09.03](../tracks/go/09-reliability/03-lru-cache-single-flight/README.md) |
| Graceful shutdown | [09.04](../tracks/node/09-reliability/04-graceful-shutdown/README.md) | [09.04](../tracks/python/09-reliability/04-graceful-shutdown/README.md) | [09.04](../tracks/go/09-reliability/04-graceful-shutdown/README.md) |
| Outbox and inbox: reliable messaging without distributed transactions | [09.05](../tracks/node/09-reliability/05-outbox-and-inbox/README.md) | [09.05](../tracks/python/09-reliability/05-outbox-and-inbox/README.md) | [09.05](../tracks/go/09-reliability/05-outbox-and-inbox/README.md) |
| **[10 Operations](10-operations.md)** | | | |
| Structured logging | [10.01](../tracks/node/10-operations/01-structured-logging/README.md) | [10.01](../tracks/python/10-operations/01-structured-logging/README.md) | [10.01](../tracks/go/10-operations/01-structured-logging/README.md) |
| Metrics in the Prometheus text format | [10.02](../tracks/node/10-operations/02-prometheus-metrics/README.md) | [10.02](../tracks/python/10-operations/02-prometheus-metrics/README.md) | [10.02](../tracks/go/10-operations/02-prometheus-metrics/README.md) |
| Liveness, readiness and health checks | [10.03](../tracks/node/10-operations/03-health-checks/README.md) | [10.03](../tracks/python/10-operations/03-health-checks/README.md) | [10.03](../tracks/go/10-operations/03-health-checks/README.md) |
| **[11 Distributed systems](11-distributed.md)** | | | |
| Consistent hashing | [11.01](../tracks/node/11-distributed/01-consistent-hashing/README.md) | [11.01](../tracks/python/11-distributed/01-consistent-hashing/README.md) | [11.01](../tracks/go/11-distributed/01-consistent-hashing/README.md) |
| Bloom filter | [11.02](../tracks/node/11-distributed/02-bloom-filter/README.md) | [11.02](../tracks/python/11-distributed/02-bloom-filter/README.md) | [11.02](../tracks/go/11-distributed/02-bloom-filter/README.md) |
| Logical clocks: Lamport and vector clocks | [11.03](../tracks/node/11-distributed/03-logical-clocks/README.md) | [11.03](../tracks/python/11-distributed/03-logical-clocks/README.md) | [11.03](../tracks/go/11-distributed/03-logical-clocks/README.md) |
| CRDTs: counters, sets and registers | [11.04](../tracks/node/11-distributed/04-crdts/README.md) | [11.04](../tracks/python/11-distributed/04-crdts/README.md) | [11.04](../tracks/go/11-distributed/04-crdts/README.md) |
| **[12 Performance](12-performance.md)** | | | |
| Latency percentiles and histograms | [12.01](../tracks/node/12-performance/01-latency-percentiles/README.md) | [12.01](../tracks/python/12-performance/01-latency-percentiles/README.md) | [12.01](../tracks/go/12-performance/01-latency-percentiles/README.md) |
| Queueing math: Little's law and a simulated queue | [12.02](../tracks/node/12-performance/02-queueing-math/README.md) | [12.02](../tracks/python/12-performance/02-queueing-math/README.md) | [12.02](../tracks/go/12-performance/02-queueing-math/README.md) |
| **[13 AI backends](13-ai.md)** | | | |
| Vector search | [13.01](../tracks/node/13-ai/01-vector-search/README.md) | [13.01](../tracks/python/13-ai/01-vector-search/README.md) | [13.01](../tracks/go/13-ai/01-vector-search/README.md) |
| Text chunking for retrieval | [13.02](../tracks/node/13-ai/02-text-chunking/README.md) | [13.02](../tracks/python/13-ai/02-text-chunking/README.md) | [13.02](../tracks/go/13-ai/02-text-chunking/README.md) |
| Tool calls and the agent loop | [13.03](../tracks/node/13-ai/03-tool-call-loop/README.md) | [13.03](../tracks/python/13-ai/03-tool-call-loop/README.md) | [13.03](../tracks/go/13-ai/03-tool-call-loop/README.md) |
| An evaluation harness | [13.04](../tracks/node/13-ai/04-eval-harness/README.md) | [13.04](../tracks/python/13-ai/04-eval-harness/README.md) | [13.04](../tracks/go/13-ai/04-eval-harness/README.md) |
<!-- /generated:coverage -->

## Adding a language, a framework or a lesson

- A new language is a new track: [adding a language or framework](../docs/adding-a-language.md).
- A missing lesson in an existing track ("not yet" above): copy the structure of the same lesson in another language, keep the topic folder name, and follow [CONTRIBUTING.md](../CONTRIBUTING.md).
- A new shared topic: add it to at least one track, then to this module's concept page. The tables update themselves.
