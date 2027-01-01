# Node.js track

The reference track: every shared topic exists here first. Node.js 22.13 or newer, standard library only (`node:test`, `node:http`, `node:sqlite`, `node:crypto`).

```bash
npm run list             # all lessons
npm run check -- 04.03   # run one lesson's tests
npm run progress         # what you have finished
npm run solution -- 04.03
```

Edit `exercise.mjs` in the lesson folder. The tests in `test.mjs` grade it. Set `SOLUTIONS=1` to run them against `solution.mjs`.

## Modules

<!-- generated:lessons -->
77 lessons in 15 modules.

**[01 JavaScript for backend](01-javascript/README.md)**

- [01.01 Reshaping data](01-javascript/01-reshaping-data/README.md)
- [01.02 An error model for services](01-javascript/02-error-model/README.md)
- [01.03 JSON at the boundary](01-javascript/03-json-boundaries/README.md)
- [01.04 Closures: once, memoize, counters](01-javascript/04-closures-and-caching/README.md)

**[02 Async](02-async/README.md)**

- [02.01 Promises and timeouts](02-async/01-promises-and-timeouts/README.md)
- [02.02 Bounded concurrency](02-async/02-bounded-concurrency/README.md)
- [02.03 Retries with exponential backoff](02-async/03-retry-with-backoff/README.md)
- [02.04 Cancellation with AbortSignal](02-async/04-cancellation/README.md)
- [02.05 Predict the event loop](02-async/05-event-loop-order/README.md)

**[03 Node.js runtime](03-node/README.md)**

- [03.01 Configuration from the environment](03-node/01-config-from-env/README.md)
- [03.02 Files and atomic writes](03-node/02-files-and-atomic-writes/README.md)
- [03.03 Streams](03-node/03-streams/README.md)
- [03.04 Build an event emitter](03-node/04-event-emitter/README.md)
- [03.05 Binary framing over TCP](03-node/05-binary-framing/README.md)

**[04 HTTP](04-http/README.md)**

- [04.01 HTTP messages on the wire](04-http/01-http-messages/README.md)
- [04.02 A server with `node:http`](04-http/02-raw-server/README.md)
- [04.03 A router](04-http/03-router/README.md)
- [04.04 Reading a request body safely](04-http/04-request-body/README.md)
- [04.05 Middleware composition](04-http/05-middleware-compose/README.md)
- [04.06 Build a mini web framework](04-http/06-mini-framework/README.md)
- [04.07 Content negotiation, ETags and Cache-Control](04-http/07-negotiation-and-caching/README.md)
- [04.08 Chunked encoding and message framing](04-http/08-chunked-encoding/README.md)
- [04.09 Set-Cookie and Cookie headers](04-http/09-cookies/README.md)

**[05 API design](05-api-design/README.md)**

- [05.01 Input validation](05-api-design/01-input-validation/README.md)
- [05.02 Pagination](05-api-design/02-pagination/README.md)
- [05.03 Filtering and sorting safely](05-api-design/03-filtering-and-sorting/README.md)
- [05.04 Idempotency keys](05-api-design/04-idempotency/README.md)
- [05.05 Rate limiting with a token bucket](05-api-design/05-rate-limiting/README.md)
- [05.06 Partial updates and optimistic concurrency](05-api-design/06-merge-patch-and-versions/README.md)

**[06 Databases](06-databases/README.md)**

- [06.01 SELECT, WHERE, ORDER BY, LIMIT](06-databases/01-select-filter-sort/README.md)
- [06.02 Joins](06-databases/02-joins/README.md)
- [06.03 Aggregation: GROUP BY, HAVING, subqueries](06-databases/03-aggregation/README.md)
- [06.04 Schema design and constraints](06-databases/04-schema-constraints/README.md)
- [06.05 The repository layer and SQL injection](06-databases/05-repository-and-injection/README.md)
- [06.06 Transactions](06-databases/06-transactions/README.md)
- [06.07 Indexes and EXPLAIN](06-databases/07-indexes-and-explain/README.md)
- [06.08 Schema migrations](06-databases/08-migrations/README.md)

**[07 Security](07-security/README.md)**

- [07.01 Password hashing](07-security/01-password-hashing/README.md)
- [07.02 Cookies and server-side sessions](07-security/02-cookies-and-sessions/README.md)
- [07.03 JSON Web Tokens (HS256)](07-security/03-jwt-hs256/README.md)
- [07.04 Authorization](07-security/04-authorization/README.md)
- [07.05 Defending against untrusted input](07-security/05-untrusted-input/README.md)
- [07.06 CORS, CSRF and security headers](07-security/06-cors-csrf-headers/README.md)
- [07.07 Signed webhooks](07-security/07-signed-webhooks/README.md)
- [07.08 Output encoding and CSP](07-security/08-output-encoding/README.md)
- [07.09 CSRF protection middleware](07-security/09-csrf/README.md)
- [07.10 Safe file uploads](07-security/10-safe-uploads/README.md)

**[08 Testing](08-testing/README.md)**

- [08.01 Tests that catch bugs](08-testing/01-tests-that-catch-bugs/README.md)
- [08.02 Dependency injection, fakes and compensation](08-testing/02-fakes-and-compensation/README.md)

**[09 Reliability](09-reliability/README.md)**

- [09.01 A job queue with retries and a dead-letter list](09-reliability/01-job-queue/README.md)
- [09.02 Circuit breaker](09-reliability/02-circuit-breaker/README.md)
- [09.03 LRU cache with TTL and single-flight loading](09-reliability/03-lru-cache-single-flight/README.md)
- [09.04 Graceful shutdown](09-reliability/04-graceful-shutdown/README.md)
- [09.05 Outbox and inbox: reliable messaging without distributed transactions](09-reliability/05-outbox-and-inbox/README.md)

**[10 Operations](10-operations/README.md)**

- [10.01 Structured logging](10-operations/01-structured-logging/README.md)
- [10.02 Metrics in the Prometheus text format](10-operations/02-prometheus-metrics/README.md)
- [10.03 Liveness, readiness and health checks](10-operations/03-health-checks/README.md)

**[11 Distributed systems](11-distributed/README.md)**

- [11.01 Consistent hashing](11-distributed/01-consistent-hashing/README.md)
- [11.02 Bloom filter](11-distributed/02-bloom-filter/README.md)
- [11.03 Logical clocks: Lamport and vector clocks](11-distributed/03-logical-clocks/README.md)
- [11.04 CRDTs: counters, sets and registers](11-distributed/04-crdts/README.md)

**[12 Performance](12-performance/README.md)**

- [12.01 Latency percentiles and histograms](12-performance/01-latency-percentiles/README.md)
- [12.02 Queueing math: Little's law and a simulated queue](12-performance/02-queueing-math/README.md)

**[13 AI backends](13-ai/README.md)**

- [13.01 Vector search](13-ai/01-vector-search/README.md)
- [13.02 Text chunking for retrieval](13-ai/02-text-chunking/README.md)
- [13.03 Tool calls and the agent loop](13-ai/03-tool-call-loop/README.md)
- [13.04 An evaluation harness](13-ai/04-eval-harness/README.md)

**[14 Networking](14-networking/README.md)**

- [14.01 Length-prefixed framing over TCP](14-networking/01-length-prefixed-framing/README.md)
- [14.02 DNS query encoder and response decoder](14-networking/02-dns-query/README.md)
- [14.03 Connection pool](14-networking/03-connection-pool/README.md)
- [14.04 Socket deadlines](14-networking/04-socket-deadlines/README.md)
- [14.05 TCP proxy](14-networking/05-tcp-proxy/README.md)

**[15 Text and regular expressions](15-text/README.md)**

- [15.01 A UTF-8 decoder and encoder](15-text/01-utf8-decoder/README.md)
- [15.02 A regular expression cookbook](15-text/02-regex-cookbook/README.md)
- [15.03 A Thompson NFA matcher](15-text/03-nfa-matcher/README.md)
- [15.04 Regular expression safety](15-text/04-regex-safety/README.md)
- [15.05 A tokenizer and parser for filter expressions](15-text/05-tokenizer/README.md)
<!-- /generated:lessons -->

Concepts shared with the other languages: [curriculum](../../curriculum/README.md). Other tracks: [Python](../python/README.md), [Go](../go/README.md).
