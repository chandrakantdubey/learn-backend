# Go track

42 lessons, `testing` only, no dependencies. Needs Go 1.22+. Same workflow as the Node.js course: read the lesson README, edit `exercise.go`, run the tests until they pass, then read the reference solution.

```bash
npm run go -- list
npm run go -- check 01
npm run go -- solution 01
```

Go has no lessons on SQL because the standard library has no database driver. The migration runner (37) is written against callbacks so it applies to `database/sql` too. Lesson numbers differ from the Python track after 38; the [overview](../README.md) maps them to topics.

| # | Lesson | You edit |
|---|---|---|
| 01 | [Routing with path parameters](01-routing/README.md) | `01-routing/exercise.go` |
| 02 | [Input validation](02-validation/README.md) | `02-validation/exercise.go` |
| 03 | [Signed tokens](03-signed-tokens/README.md) | `03-signed-tokens/exercise.go` |
| 04 | [Token bucket rate limiter](04-token-bucket/README.md) | `04-token-bucket/exercise.go` |
| 05 | [LRU cache with TTL](05-lru-cache/README.md) | `05-lru-cache/exercise.go` |
| 06 | [Retry with exponential backoff and jitter](06-retry-backoff/README.md) | `06-retry-backoff/exercise.go` |
| 07 | [Idempotency keys](07-idempotency/README.md) | `07-idempotency/exercise.go` |
| 08 | [Circuit breaker](08-circuit-breaker/README.md) | `08-circuit-breaker/exercise.go` |
| 09 | [Cursor pagination](09-cursor-pagination/README.md) | `09-cursor-pagination/exercise.go` |
| 10 | [Bounded concurrency with goroutines](10-bounded-concurrency/README.md) | `10-bounded-concurrency/exercise.go` |
| 11 | [Consistent hashing](11-consistent-hashing/README.md) | `11-consistent-hashing/exercise.go` |
| 12 | [Bloom filter](12-bloom-filter/README.md) | `12-bloom-filter/exercise.go` |
| 13 | [Logical clocks: Lamport and vector clocks](13-logical-clocks/README.md) | `13-logical-clocks/exercise.go` |
| 14 | [Latency percentiles and histograms](14-latency-percentiles/README.md) | `14-latency-percentiles/exercise.go` |
| 15 | [Signed webhooks](15-signed-webhooks/README.md) | `15-signed-webhooks/exercise.go` |
| 16 | [HTTP/1.1 request parser](16-http-request-parser/README.md) | `16-http-request-parser/exercise.go` |
| 17 | [Length-prefixed binary frames](17-binary-framing/README.md) | `17-binary-framing/exercise.go` |
| 18 | [Job queue with retries and a dead-letter list](18-job-queue/README.md) | `18-job-queue/exercise.go` |
| 19 | [Configuration from the environment](19-config-from-env/README.md) | `19-config-from-env/exercise.go` |
| 20 | [Streaming line splitter](20-line-splitter/README.md) | `20-line-splitter/exercise.go` |
| 21 | [Middleware composition](21-middleware/README.md) | `21-middleware/exercise.go` |
| 22 | [ETags and conditional requests](22-conditional-requests/README.md) | `22-conditional-requests/exercise.go` |
| 23 | [Safe filtering and sorting](23-filter-and-sort/README.md) | `23-filter-and-sort/exercise.go` |
| 24 | [JSON Merge Patch with optimistic locking](24-merge-patch/README.md) | `24-merge-patch/exercise.go` |
| 25 | [Resource-level authorization](25-authorization/README.md) | `25-authorization/exercise.go` |
| 26 | [Path traversal and SSRF guards](26-safe-paths-and-urls/README.md) | `26-safe-paths-and-urls/exercise.go` |
| 27 | [Structured logging with redaction](27-structured-logging/README.md) | `27-structured-logging/exercise.go` |
| 28 | [Prometheus metrics](28-prometheus-metrics/README.md) | `28-prometheus-metrics/exercise.go` |
| 29 | [Health checks](29-health-checks/README.md) | `29-health-checks/exercise.go` |
| 30 | [Single-flight](30-single-flight/README.md) | `30-single-flight/exercise.go` |
| 31 | [Password hashing with PBKDF2](31-password-hashing/README.md) | `31-password-hashing/exercise.go` |
| 32 | [Cookies](32-cookies/README.md) | `32-cookies/exercise.go` |
| 33 | [Transactional outbox and idempotent inbox](33-outbox-and-inbox/README.md) | `33-outbox-and-inbox/exercise.go` |
| 34 | [Timeouts, cancellation and racing with `context`](34-timeouts-and-cancellation/README.md) | `34-timeouts-and-cancellation/exercise.go` |
| 35 | [Event emitter](35-event-emitter/README.md) | `35-event-emitter/exercise.go` |
| 36 | [Graceful shutdown](36-graceful-shutdown/README.md) | `36-graceful-shutdown/exercise.go` |
| 37 | [Migration runner](37-migrations-runner/README.md) | `37-migrations-runner/exercise.go` |
| 38 | [A JSON HTTP API with `net/http`](38-http-api-handler/README.md) | `38-http-api-handler/exercise.go` |
| 39 | [Vector search](39-vector-search/README.md) | `39-vector-search/exercise.go` |
| 40 | [Text chunking for retrieval](40-text-chunking/README.md) | `40-text-chunking/exercise.go` |
| 41 | [Tool calls and the agent loop](41-tool-call-loop/README.md) | `41-tool-call-loop/exercise.go` |
| 42 | [An evaluation harness](42-eval-harness/README.md) | `42-eval-harness/exercise.go` |

Other languages: [adding a language or framework](../../docs/adding-a-language.md).
