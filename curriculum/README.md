# Handbook

The handbook teaches backend engineering subject by subject, from how a process talks to the kernel to consensus, security and AI backends. Each chapter explains the mechanism from first principles, shows it with real captures and measurements, runs the same example in Node.js, Python and Go, and ends with failure modes, a production checklist, exercises and references to the specifications.

The lessons practice what the chapters teach. Every language track has the same lesson ids for shared topics: lesson `04.03` is the router in Node.js, Python and Go alike. Each part below links the lessons that practice it.

*Figure: the handbook explains a subject, the lessons in every language practice it, and the projects combine it with everything else.*

```mermaid
flowchart LR
    H["handbook chapter<br>mechanism, captures, failure modes"] --> L["lessons<br>Node.js, Python, Go"]
    L --> P["projects<br>acceptance suites in every language"]
    H --> X["exercises and check-yourself questions"]
```

## Contents

<!-- generated:handbook -->
13 parts, 7 chapters so far.

**Part 1. [Foundations: how a server runs](foundations/README.md)**

- **1.** [Processes, the kernel and system calls](foundations/01-processes-and-system-calls.md)
- **2.** [File descriptors and I/O](foundations/02-file-descriptors-and-io.md)
- **3.** [Memory](foundations/03-memory.md)
- **5.** [Concurrency models](foundations/05-concurrency-models.md)
- **6.** [Shared state](foundations/06-shared-state.md)

**Part 2. [Networking](networking/README.md)**

- **2.** [TCP in depth](networking/02-tcp.md)

**Part 3. [Text, encodings and regular expressions](text/README.md)**

- **7.** [Catastrophic backtracking and ReDoS](text/07-catastrophic-backtracking.md)

**Part 4. [HTTP](http/README.md)**

Chapters in progress.

**Part 5. [API design](api-design/README.md)**

Chapters in progress.

**Part 6. [Databases](databases/README.md)**

Chapters in progress.

**Part 7. [Security](security/README.md)**

Chapters in progress.

**Part 8. [Testing](testing/README.md)**

Chapters in progress.

**Part 9. [Reliability](reliability/README.md)**

Chapters in progress.

**Part 10. [Operations and observability](operations/README.md)**

Chapters in progress.

**Part 11. [Distributed systems](distributed/README.md)**

Chapters in progress.

**Part 12. [Performance](performance/README.md)**

Chapters in progress.

**Part 13. [AI backends](ai/README.md)**

Chapters in progress.
<!-- /generated:handbook -->

## Reading paths

- **New to backend work:** Foundations, Networking, HTTP, API design, Databases, Security, then Testing and Reliability.
- **Know a web framework, want the layers underneath:** Networking, HTTP, Text, then Security.
- **Preparing for system design work:** Databases, Reliability, Distributed systems, Performance, then the [architecture write-ups](../docs/architecture/README.md).

## How lessons relate to parts

| Lesson modules | Where |
|---|---|
| 01 to 03 | language-specific: each track teaches data and errors, async or concurrency, and runtime and I/O in its own idiom ([tracks](../tracks/README.md)) |
| 04 to 15 | shared: the same topics and ids in every language, linked from the matching part |

## Coverage

This table is generated from the lessons on disk (`npm run coverage`) and checked by `npm run verify`.

<!-- generated:coverage -->
Lessons per language: Node.js 77, Python 77, Go 70. "not yet" marks a gap that a contributor can fill.

| Topic | Node.js | Python | Go |
|---|---|---|---|
| **[04 HTTP](http/README.md)** | | | |
| HTTP messages on the wire | [04.01](../tracks/node/04-http/01-http-messages/README.md) | [04.01](../tracks/python/04-http/01-http-messages/README.md) | [04.01](../tracks/go/04-http/01-http-messages/README.md) |
| A raw HTTP server | [04.02](../tracks/node/04-http/02-raw-server/README.md) | [04.02](../tracks/python/04-http/02-raw-server/README.md) | [04.02](../tracks/go/04-http/02-raw-server/README.md) |
| A router | [04.03](../tracks/node/04-http/03-router/README.md) | [04.03](../tracks/python/04-http/03-router/README.md) | [04.03](../tracks/go/04-http/03-router/README.md) |
| Reading a request body safely | [04.04](../tracks/node/04-http/04-request-body/README.md) | [04.04](../tracks/python/04-http/04-request-body/README.md) | [04.04](../tracks/go/04-http/04-request-body/README.md) |
| Middleware composition | [04.05](../tracks/node/04-http/05-middleware-compose/README.md) | [04.05](../tracks/python/04-http/05-middleware-compose/README.md) | [04.05](../tracks/go/04-http/05-middleware-compose/README.md) |
| Build a mini web framework | [04.06](../tracks/node/04-http/06-mini-framework/README.md) | [04.06](../tracks/python/04-http/06-mini-framework/README.md) | [04.06](../tracks/go/04-http/06-mini-framework/README.md) |
| Content negotiation, ETags and Cache-Control | [04.07](../tracks/node/04-http/07-negotiation-and-caching/README.md) | [04.07](../tracks/python/04-http/07-negotiation-and-caching/README.md) | [04.07](../tracks/go/04-http/07-negotiation-and-caching/README.md) |
| Chunked encoding and message framing | [04.08](../tracks/node/04-http/08-chunked-encoding/README.md) | [04.08](../tracks/python/04-http/08-chunked-encoding/README.md) | [04.08](../tracks/go/04-http/08-chunked-encoding/README.md) |
| Set-Cookie and Cookie headers | [04.09](../tracks/node/04-http/09-cookies/README.md) | [04.09](../tracks/python/04-http/09-cookies/README.md) | [04.09](../tracks/go/04-http/09-cookies/README.md) |
| **[05 API design](api-design/README.md)** | | | |
| Input validation | [05.01](../tracks/node/05-api-design/01-input-validation/README.md) | [05.01](../tracks/python/05-api-design/01-input-validation/README.md) | [05.01](../tracks/go/05-api-design/01-input-validation/README.md) |
| Pagination | [05.02](../tracks/node/05-api-design/02-pagination/README.md) | [05.02](../tracks/python/05-api-design/02-pagination/README.md) | [05.02](../tracks/go/05-api-design/02-pagination/README.md) |
| Filtering and sorting safely | [05.03](../tracks/node/05-api-design/03-filtering-and-sorting/README.md) | [05.03](../tracks/python/05-api-design/03-filtering-and-sorting/README.md) | [05.03](../tracks/go/05-api-design/03-filtering-and-sorting/README.md) |
| Idempotency keys | [05.04](../tracks/node/05-api-design/04-idempotency/README.md) | [05.04](../tracks/python/05-api-design/04-idempotency/README.md) | [05.04](../tracks/go/05-api-design/04-idempotency/README.md) |
| Rate limiting with a token bucket | [05.05](../tracks/node/05-api-design/05-rate-limiting/README.md) | [05.05](../tracks/python/05-api-design/05-rate-limiting/README.md) | [05.05](../tracks/go/05-api-design/05-rate-limiting/README.md) |
| Partial updates and optimistic concurrency | [05.06](../tracks/node/05-api-design/06-merge-patch-and-versions/README.md) | [05.06](../tracks/python/05-api-design/06-merge-patch-and-versions/README.md) | [05.06](../tracks/go/05-api-design/06-merge-patch-and-versions/README.md) |
| **[06 Databases](databases/README.md)** | | | |
| SELECT, WHERE, ORDER BY, LIMIT | [06.01](../tracks/node/06-databases/01-select-filter-sort/README.md) | [06.01](../tracks/python/06-databases/01-select-filter-sort/README.md) | not yet |
| Joins | [06.02](../tracks/node/06-databases/02-joins/README.md) | [06.02](../tracks/python/06-databases/02-joins/README.md) | not yet |
| Aggregation: GROUP BY, HAVING, subqueries | [06.03](../tracks/node/06-databases/03-aggregation/README.md) | [06.03](../tracks/python/06-databases/03-aggregation/README.md) | not yet |
| Schema design and constraints | [06.04](../tracks/node/06-databases/04-schema-constraints/README.md) | [06.04](../tracks/python/06-databases/04-schema-constraints/README.md) | not yet |
| The repository layer and SQL injection | [06.05](../tracks/node/06-databases/05-repository-and-injection/README.md) | [06.05](../tracks/python/06-databases/05-repository-and-injection/README.md) | not yet |
| Transactions | [06.06](../tracks/node/06-databases/06-transactions/README.md) | [06.06](../tracks/python/06-databases/06-transactions/README.md) | not yet |
| Indexes and EXPLAIN | [06.07](../tracks/node/06-databases/07-indexes-and-explain/README.md) | [06.07](../tracks/python/06-databases/07-indexes-and-explain/README.md) | not yet |
| Schema migrations | [06.08](../tracks/node/06-databases/08-migrations/README.md) | [06.08](../tracks/python/06-databases/08-migrations/README.md) | [06.08](../tracks/go/06-databases/08-migrations/README.md) |
| **[07 Security](security/README.md)** | | | |
| Password hashing | [07.01](../tracks/node/07-security/01-password-hashing/README.md) | [07.01](../tracks/python/07-security/01-password-hashing/README.md) | [07.01](../tracks/go/07-security/01-password-hashing/README.md) |
| Cookies and server-side sessions | [07.02](../tracks/node/07-security/02-cookies-and-sessions/README.md) | [07.02](../tracks/python/07-security/02-cookies-and-sessions/README.md) | [07.02](../tracks/go/07-security/02-cookies-and-sessions/README.md) |
| Signed tokens (JWT, HS256) | [07.03](../tracks/node/07-security/03-jwt-hs256/README.md) | [07.03](../tracks/python/07-security/03-jwt-hs256/README.md) | [07.03](../tracks/go/07-security/03-jwt-hs256/README.md) |
| Authorization | [07.04](../tracks/node/07-security/04-authorization/README.md) | [07.04](../tracks/python/07-security/04-authorization/README.md) | [07.04](../tracks/go/07-security/04-authorization/README.md) |
| Defending against untrusted input | [07.05](../tracks/node/07-security/05-untrusted-input/README.md) | [07.05](../tracks/python/07-security/05-untrusted-input/README.md) | [07.05](../tracks/go/07-security/05-untrusted-input/README.md) |
| CORS, CSRF and security headers | [07.06](../tracks/node/07-security/06-cors-csrf-headers/README.md) | [07.06](../tracks/python/07-security/06-cors-csrf-headers/README.md) | [07.06](../tracks/go/07-security/06-cors-csrf-headers/README.md) |
| Signed webhooks | [07.07](../tracks/node/07-security/07-signed-webhooks/README.md) | [07.07](../tracks/python/07-security/07-signed-webhooks/README.md) | [07.07](../tracks/go/07-security/07-signed-webhooks/README.md) |
| Output encoding and CSP | [07.08](../tracks/node/07-security/08-output-encoding/README.md) | [07.08](../tracks/python/07-security/08-output-encoding/README.md) | [07.08](../tracks/go/07-security/08-output-encoding/README.md) |
| CSRF protection middleware | [07.09](../tracks/node/07-security/09-csrf/README.md) | [07.09](../tracks/python/07-security/09-csrf/README.md) | [07.09](../tracks/go/07-security/09-csrf/README.md) |
| Safe file uploads | [07.10](../tracks/node/07-security/10-safe-uploads/README.md) | [07.10](../tracks/python/07-security/10-safe-uploads/README.md) | [07.10](../tracks/go/07-security/10-safe-uploads/README.md) |
| **[08 Testing](testing/README.md)** | | | |
| Tests that catch bugs | [08.01](../tracks/node/08-testing/01-tests-that-catch-bugs/README.md) | [08.01](../tracks/python/08-testing/01-tests-that-catch-bugs/README.md) | [08.01](../tracks/go/08-testing/01-tests-that-catch-bugs/README.md) |
| Dependency injection, fakes and compensation | [08.02](../tracks/node/08-testing/02-fakes-and-compensation/README.md) | [08.02](../tracks/python/08-testing/02-fakes-and-compensation/README.md) | [08.02](../tracks/go/08-testing/02-fakes-and-compensation/README.md) |
| **[09 Reliability](reliability/README.md)** | | | |
| A job queue with retries and a dead-letter list | [09.01](../tracks/node/09-reliability/01-job-queue/README.md) | [09.01](../tracks/python/09-reliability/01-job-queue/README.md) | [09.01](../tracks/go/09-reliability/01-job-queue/README.md) |
| Circuit breaker | [09.02](../tracks/node/09-reliability/02-circuit-breaker/README.md) | [09.02](../tracks/python/09-reliability/02-circuit-breaker/README.md) | [09.02](../tracks/go/09-reliability/02-circuit-breaker/README.md) |
| LRU cache with TTL and single-flight loading | [09.03](../tracks/node/09-reliability/03-lru-cache-single-flight/README.md) | [09.03](../tracks/python/09-reliability/03-lru-cache-single-flight/README.md) | [09.03](../tracks/go/09-reliability/03-lru-cache-single-flight/README.md) |
| Graceful shutdown | [09.04](../tracks/node/09-reliability/04-graceful-shutdown/README.md) | [09.04](../tracks/python/09-reliability/04-graceful-shutdown/README.md) | [09.04](../tracks/go/09-reliability/04-graceful-shutdown/README.md) |
| Outbox and inbox: reliable messaging without distributed transactions | [09.05](../tracks/node/09-reliability/05-outbox-and-inbox/README.md) | [09.05](../tracks/python/09-reliability/05-outbox-and-inbox/README.md) | [09.05](../tracks/go/09-reliability/05-outbox-and-inbox/README.md) |
| **[10 Operations](operations/README.md)** | | | |
| Structured logging | [10.01](../tracks/node/10-operations/01-structured-logging/README.md) | [10.01](../tracks/python/10-operations/01-structured-logging/README.md) | [10.01](../tracks/go/10-operations/01-structured-logging/README.md) |
| Metrics in the Prometheus text format | [10.02](../tracks/node/10-operations/02-prometheus-metrics/README.md) | [10.02](../tracks/python/10-operations/02-prometheus-metrics/README.md) | [10.02](../tracks/go/10-operations/02-prometheus-metrics/README.md) |
| Liveness, readiness and health checks | [10.03](../tracks/node/10-operations/03-health-checks/README.md) | [10.03](../tracks/python/10-operations/03-health-checks/README.md) | [10.03](../tracks/go/10-operations/03-health-checks/README.md) |
| **[11 Distributed systems](distributed/README.md)** | | | |
| Consistent hashing | [11.01](../tracks/node/11-distributed/01-consistent-hashing/README.md) | [11.01](../tracks/python/11-distributed/01-consistent-hashing/README.md) | [11.01](../tracks/go/11-distributed/01-consistent-hashing/README.md) |
| Bloom filter | [11.02](../tracks/node/11-distributed/02-bloom-filter/README.md) | [11.02](../tracks/python/11-distributed/02-bloom-filter/README.md) | [11.02](../tracks/go/11-distributed/02-bloom-filter/README.md) |
| Logical clocks: Lamport and vector clocks | [11.03](../tracks/node/11-distributed/03-logical-clocks/README.md) | [11.03](../tracks/python/11-distributed/03-logical-clocks/README.md) | [11.03](../tracks/go/11-distributed/03-logical-clocks/README.md) |
| CRDTs: counters, sets and registers | [11.04](../tracks/node/11-distributed/04-crdts/README.md) | [11.04](../tracks/python/11-distributed/04-crdts/README.md) | [11.04](../tracks/go/11-distributed/04-crdts/README.md) |
| **[12 Performance](performance/README.md)** | | | |
| Latency percentiles and histograms | [12.01](../tracks/node/12-performance/01-latency-percentiles/README.md) | [12.01](../tracks/python/12-performance/01-latency-percentiles/README.md) | [12.01](../tracks/go/12-performance/01-latency-percentiles/README.md) |
| Queueing math: Little's law and a simulated queue | [12.02](../tracks/node/12-performance/02-queueing-math/README.md) | [12.02](../tracks/python/12-performance/02-queueing-math/README.md) | [12.02](../tracks/go/12-performance/02-queueing-math/README.md) |
| **[13 AI backends](ai/README.md)** | | | |
| Vector search | [13.01](../tracks/node/13-ai/01-vector-search/README.md) | [13.01](../tracks/python/13-ai/01-vector-search/README.md) | [13.01](../tracks/go/13-ai/01-vector-search/README.md) |
| Text chunking for retrieval | [13.02](../tracks/node/13-ai/02-text-chunking/README.md) | [13.02](../tracks/python/13-ai/02-text-chunking/README.md) | [13.02](../tracks/go/13-ai/02-text-chunking/README.md) |
| Tool calls and the agent loop | [13.03](../tracks/node/13-ai/03-tool-call-loop/README.md) | [13.03](../tracks/python/13-ai/03-tool-call-loop/README.md) | [13.03](../tracks/go/13-ai/03-tool-call-loop/README.md) |
| An evaluation harness | [13.04](../tracks/node/13-ai/04-eval-harness/README.md) | [13.04](../tracks/python/13-ai/04-eval-harness/README.md) | [13.04](../tracks/go/13-ai/04-eval-harness/README.md) |
| **[14 Networking](networking/README.md)** | | | |
| Length-prefixed framing over TCP | [14.01](../tracks/node/14-networking/01-length-prefixed-framing/README.md) | [14.01](../tracks/python/14-networking/01-length-prefixed-framing/README.md) | [14.01](../tracks/go/14-networking/01-length-prefixed-framing/README.md) |
| DNS query encoder and response decoder | [14.02](../tracks/node/14-networking/02-dns-query/README.md) | [14.02](../tracks/python/14-networking/02-dns-query/README.md) | [14.02](../tracks/go/14-networking/02-dns-query/README.md) |
| Connection pool | [14.03](../tracks/node/14-networking/03-connection-pool/README.md) | [14.03](../tracks/python/14-networking/03-connection-pool/README.md) | [14.03](../tracks/go/14-networking/03-connection-pool/README.md) |
| Socket deadlines | [14.04](../tracks/node/14-networking/04-socket-deadlines/README.md) | [14.04](../tracks/python/14-networking/04-socket-deadlines/README.md) | [14.04](../tracks/go/14-networking/04-socket-deadlines/README.md) |
| TCP proxy | [14.05](../tracks/node/14-networking/05-tcp-proxy/README.md) | [14.05](../tracks/python/14-networking/05-tcp-proxy/README.md) | [14.05](../tracks/go/14-networking/05-tcp-proxy/README.md) |
| **[15 Text, encodings and regular expressions](text/README.md)** | | | |
| A UTF-8 decoder and encoder | [15.01](../tracks/node/15-text/01-utf8-decoder/README.md) | [15.01](../tracks/python/15-text/01-utf8-decoder/README.md) | [15.01](../tracks/go/15-text/01-utf8-decoder/README.md) |
| A regular expression cookbook | [15.02](../tracks/node/15-text/02-regex-cookbook/README.md) | [15.02](../tracks/python/15-text/02-regex-cookbook/README.md) | [15.02](../tracks/go/15-text/02-regex-cookbook/README.md) |
| A Thompson NFA matcher | [15.03](../tracks/node/15-text/03-nfa-matcher/README.md) | [15.03](../tracks/python/15-text/03-nfa-matcher/README.md) | [15.03](../tracks/go/15-text/03-nfa-matcher/README.md) |
| Regular expression safety | [15.04](../tracks/node/15-text/04-regex-safety/README.md) | [15.04](../tracks/python/15-text/04-regex-safety/README.md) | [15.04](../tracks/go/15-text/04-regex-safety/README.md) |
| A tokenizer and parser for filter expressions | [15.05](../tracks/node/15-text/05-tokenizer/README.md) | [15.05](../tracks/python/15-text/05-tokenizer/README.md) | [15.05](../tracks/go/15-text/05-tokenizer/README.md) |
<!-- /generated:coverage -->

## Contributing

- A chapter: follow [writing a handbook chapter](../docs/writing-handbook-chapters.md) and the [handbook plan](../docs/plans/handbook.md).
- A new language is a new track: [adding a language or framework](../docs/adding-a-language.md).
- A missing lesson ("not yet" above): copy the structure of the same lesson in another language, keep the topic folder name, and follow [CONTRIBUTING.md](../CONTRIBUTING.md).
