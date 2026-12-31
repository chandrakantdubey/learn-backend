# Python track

45 lessons, `unittest` only, no dependencies. Needs Python 3.11+. Same workflow as the Node.js course: read the lesson README, edit `exercise.py`, run the tests until they pass, then read the reference solution.

```bash
npm run py -- list
npm run py -- check 01
npm run py -- solution 01
```

Lessons 39 to 41 (SQL with `sqlite3`) exist only in the Python track, because Go's standard library has no SQLite driver and this course uses no dependencies. Lesson numbers differ between tracks after 38; the [overview](../README.md) maps them to topics.

| # | Lesson | You edit |
|---|---|---|
| 01 | [Routing with path parameters](01-routing/README.md) | `01-routing/exercise.py` |
| 02 | [Input validation](02-validation/README.md) | `02-validation/exercise.py` |
| 03 | [Signed tokens](03-signed-tokens/README.md) | `03-signed-tokens/exercise.py` |
| 04 | [Token bucket rate limiter](04-token-bucket/README.md) | `04-token-bucket/exercise.py` |
| 05 | [LRU cache with TTL](05-lru-cache/README.md) | `05-lru-cache/exercise.py` |
| 06 | [Retry with exponential backoff and jitter](06-retry-backoff/README.md) | `06-retry-backoff/exercise.py` |
| 07 | [Idempotency keys](07-idempotency/README.md) | `07-idempotency/exercise.py` |
| 08 | [Circuit breaker](08-circuit-breaker/README.md) | `08-circuit-breaker/exercise.py` |
| 09 | [Cursor pagination](09-cursor-pagination/README.md) | `09-cursor-pagination/exercise.py` |
| 10 | [Bounded concurrency with asyncio](10-bounded-concurrency/README.md) | `10-bounded-concurrency/exercise.py` |
| 11 | [Consistent hashing](11-consistent-hashing/README.md) | `11-consistent-hashing/exercise.py` |
| 12 | [Bloom filter](12-bloom-filter/README.md) | `12-bloom-filter/exercise.py` |
| 13 | [Logical clocks: Lamport and vector clocks](13-logical-clocks/README.md) | `13-logical-clocks/exercise.py` |
| 14 | [Latency percentiles and histograms](14-latency-percentiles/README.md) | `14-latency-percentiles/exercise.py` |
| 15 | [Signed webhooks](15-signed-webhooks/README.md) | `15-signed-webhooks/exercise.py` |
| 16 | [HTTP/1.1 request parser](16-http-request-parser/README.md) | `16-http-request-parser/exercise.py` |
| 17 | [Length-prefixed binary frames](17-binary-framing/README.md) | `17-binary-framing/exercise.py` |
| 18 | [Job queue with retries and a dead-letter list](18-job-queue/README.md) | `18-job-queue/exercise.py` |
| 19 | [Configuration from the environment](19-config-from-env/README.md) | `19-config-from-env/exercise.py` |
| 20 | [Streaming line splitter](20-line-splitter/README.md) | `20-line-splitter/exercise.py` |
| 21 | [Middleware composition](21-middleware/README.md) | `21-middleware/exercise.py` |
| 22 | [ETags and conditional requests](22-conditional-requests/README.md) | `22-conditional-requests/exercise.py` |
| 23 | [Safe filtering and sorting](23-filter-and-sort/README.md) | `23-filter-and-sort/exercise.py` |
| 24 | [JSON Merge Patch with optimistic locking](24-merge-patch/README.md) | `24-merge-patch/exercise.py` |
| 25 | [Resource-level authorization](25-authorization/README.md) | `25-authorization/exercise.py` |
| 26 | [Path traversal and SSRF guards](26-safe-paths-and-urls/README.md) | `26-safe-paths-and-urls/exercise.py` |
| 27 | [Structured logging with redaction](27-structured-logging/README.md) | `27-structured-logging/exercise.py` |
| 28 | [Prometheus metrics](28-prometheus-metrics/README.md) | `28-prometheus-metrics/exercise.py` |
| 29 | [Health checks](29-health-checks/README.md) | `29-health-checks/exercise.py` |
| 30 | [Single-flight](30-single-flight/README.md) | `30-single-flight/exercise.py` |
| 31 | [Password hashing with PBKDF2](31-password-hashing/README.md) | `31-password-hashing/exercise.py` |
| 32 | [Cookies](32-cookies/README.md) | `32-cookies/exercise.py` |
| 33 | [Transactional outbox and idempotent inbox](33-outbox-and-inbox/README.md) | `33-outbox-and-inbox/exercise.py` |
| 34 | [Timeouts, cancellation and racing with asyncio](34-timeouts-and-cancellation/README.md) | `34-timeouts-and-cancellation/exercise.py` |
| 35 | [Event emitter](35-event-emitter/README.md) | `35-event-emitter/exercise.py` |
| 36 | [Graceful shutdown](36-graceful-shutdown/README.md) | `36-graceful-shutdown/exercise.py` |
| 37 | [Migration runner](37-migrations-runner/README.md) | `37-migrations-runner/exercise.py` |
| 38 | [A JSON HTTP API as a WSGI app](38-http-api-handler/README.md) | `38-http-api-handler/exercise.py` |
| 39 | [SQL queries with `sqlite3`](39-sql-queries/README.md) | `39-sql-queries/exercise.py` |
| 40 | [SQL transactions: moving money safely](40-sql-transactions/README.md) | `40-sql-transactions/exercise.py` |
| 41 | [SQL indexes and `EXPLAIN QUERY PLAN`](41-sql-indexes/README.md) | `41-sql-indexes/exercise.py` |
| 42 | [Vector search](42-vector-search/README.md) | `42-vector-search/exercise.py` |
| 43 | [Text chunking for retrieval](43-text-chunking/README.md) | `43-text-chunking/exercise.py` |
| 44 | [Tool calls and the agent loop](44-tool-call-loop/README.md) | `44-tool-call-loop/exercise.py` |
| 45 | [An evaluation harness](45-eval-harness/README.md) | `45-eval-harness/exercise.py` |

Other languages: [adding a language or framework](../../docs/adding-a-language.md).
