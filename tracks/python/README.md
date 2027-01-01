# Python track

Python 3.11 or newer, standard library only (`unittest`, `asyncio`, `sqlite3`, `http.server`, `hashlib`). Same workflow and the same lesson ids as the Node.js track.

```bash
npm run py -- list
npm run py -- check 04.03
npm run py -- progress
npm run py -- solution 04.03
```

Without npm: `cd tracks/python/04-http/03-router && python3 -m unittest test_lesson.py`. Edit `exercise.py`. Set `SOLUTIONS=1` to run the same tests against `solution.py`.

## Modules

<!-- generated:lessons -->
77 lessons in 15 modules.

**[01 Python for backend](01-python/README.md)**

- [01.01 Reshaping data](01-python/01-reshaping-data/README.md)
- [01.02 An error model](01-python/02-error-model/README.md)
- [01.03 JSON at the boundaries](01-python/03-json-boundaries/README.md)
- [01.04 Closures, decorators and caching](01-python/04-closures-and-caching/README.md)

**[02 Async with asyncio](02-async/README.md)**

- [02.01 Timeouts, cancellation and racing with asyncio](02-async/01-timeouts-and-cancellation/README.md)
- [02.02 Bounded concurrency with asyncio](02-async/02-bounded-concurrency/README.md)
- [02.03 Retry with exponential backoff and jitter](02-async/03-retry-with-backoff/README.md)
- [02.04 Producer and consumer with a bounded queue](02-async/04-producer-consumer/README.md)
- [02.05 Predicting the event loop](02-async/05-event-loop-order/README.md)

**[03 Runtime, files and I/O](03-runtime/README.md)**

- [03.01 Configuration from the environment](03-runtime/01-config-from-env/README.md)
- [03.02 Files and atomic writes](03-runtime/02-files-and-atomic-writes/README.md)
- [03.03 Streaming line splitter](03-runtime/03-streams/README.md)
- [03.04 Event emitter](03-runtime/04-event-emitter/README.md)
- [03.05 Length-prefixed binary frames](03-runtime/05-binary-framing/README.md)

**[04 HTTP](04-http/README.md)**

- [04.01 HTTP/1.1 request parser](04-http/01-http-messages/README.md)
- [04.02 A raw HTTP server](04-http/02-raw-server/README.md)
- [04.03 Routing with path parameters](04-http/03-router/README.md)
- [04.04 Reading a request body safely](04-http/04-request-body/README.md)
- [04.05 Middleware composition](04-http/05-middleware-compose/README.md)
- [04.06 A JSON HTTP API as a WSGI app](04-http/06-mini-framework/README.md)
- [04.07 ETags and conditional requests](04-http/07-negotiation-and-caching/README.md)
- [04.08 Chunked encoding and message framing](04-http/08-chunked-encoding/README.md)
- [04.09 Set-Cookie and Cookie headers](04-http/09-cookies/README.md)

**[05 API design](05-api-design/README.md)**

- [05.01 Input validation](05-api-design/01-input-validation/README.md)
- [05.02 Cursor pagination](05-api-design/02-pagination/README.md)
- [05.03 Safe filtering and sorting](05-api-design/03-filtering-and-sorting/README.md)
- [05.04 Idempotency keys](05-api-design/04-idempotency/README.md)
- [05.05 Token bucket rate limiter](05-api-design/05-rate-limiting/README.md)
- [05.06 JSON Merge Patch with optimistic locking](05-api-design/06-merge-patch-and-versions/README.md)

**[06 Databases](06-databases/README.md)**

- [06.01 SELECT, WHERE, ORDER BY, LIMIT](06-databases/01-select-filter-sort/README.md)
- [06.02 Joins](06-databases/02-joins/README.md)
- [06.03 Aggregation: GROUP BY, HAVING, subqueries](06-databases/03-aggregation/README.md)
- [06.04 Schema design and constraints](06-databases/04-schema-constraints/README.md)
- [06.05 SQL queries with `sqlite3`](06-databases/05-repository-and-injection/README.md)
- [06.06 SQL transactions: moving money safely](06-databases/06-transactions/README.md)
- [06.07 SQL indexes and `EXPLAIN QUERY PLAN`](06-databases/07-indexes-and-explain/README.md)
- [06.08 Migration runner](06-databases/08-migrations/README.md)

**[07 Security](07-security/README.md)**

- [07.01 Password hashing with PBKDF2](07-security/01-password-hashing/README.md)
- [07.02 Cookies](07-security/02-cookies-and-sessions/README.md)
- [07.03 Signed tokens](07-security/03-jwt-hs256/README.md)
- [07.04 Resource-level authorization](07-security/04-authorization/README.md)
- [07.05 Path traversal and SSRF guards](07-security/05-untrusted-input/README.md)
- [07.06 CORS, CSRF and security headers](07-security/06-cors-csrf-headers/README.md)
- [07.07 Signed webhooks](07-security/07-signed-webhooks/README.md)
- [07.08 Output encoding and CSP](07-security/08-output-encoding/README.md)
- [07.09 CSRF protection middleware](07-security/09-csrf/README.md)
- [07.10 Safe file uploads](07-security/10-safe-uploads/README.md)

**[08 Testing](08-testing/README.md)**

- [08.01 Tests that catch bugs](08-testing/01-tests-that-catch-bugs/README.md)
- [08.02 Dependency injection, fakes and compensation](08-testing/02-fakes-and-compensation/README.md)

**[09 Reliability](09-reliability/README.md)**

- [09.01 Job queue with retries and a dead-letter list](09-reliability/01-job-queue/README.md)
- [09.02 Circuit breaker](09-reliability/02-circuit-breaker/README.md)
- [09.03 LRU cache with TTL and single-flight loading](09-reliability/03-lru-cache-single-flight/README.md)
- [09.04 Graceful shutdown](09-reliability/04-graceful-shutdown/README.md)
- [09.05 Transactional outbox and idempotent inbox](09-reliability/05-outbox-and-inbox/README.md)

**[10 Operations](10-operations/README.md)**

- [10.01 Structured logging with redaction](10-operations/01-structured-logging/README.md)
- [10.02 Prometheus metrics](10-operations/02-prometheus-metrics/README.md)
- [10.03 Health checks](10-operations/03-health-checks/README.md)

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

Concepts shared with the other languages: [curriculum](../../curriculum/README.md). Other tracks: [Node.js](../node/README.md), [Go](../go/README.md). Further reading: [Python and Go resources](../../docs/learning-resources/python-and-go.md).
