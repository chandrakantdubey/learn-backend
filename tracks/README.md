# Python and Go tracks

The same backend ideas as the Node.js lessons, written in Python and in Go. Each lesson has a README with the task, a starter file with stubs, a hidden-nothing test file, and a reference solution. Make the tests pass, then compare with the solution.

The ten lessons are the building blocks that appear in almost every service, chosen so you can compare idioms across languages.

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

## Python

Python 3.11 or newer. Standard library only (`unittest`).

```bash
npm run py -- list          # all lessons
npm run py -- check 01      # run the tests for lesson 01
npm run py -- solution 01   # path to the reference solution
```

Or without npm: `cd tracks/python/01-routing && python3 -m unittest test_lesson.py`. Edit `exercise.py`. Set `SOLUTIONS=1` to run the same tests against `solution.py`.

## Go

Go 1.22 or newer. Standard library only (`testing`).

```bash
npm run go -- list
npm run go -- check 01
npm run go -- solution 01
```

Or without npm: `cd tracks/go/01-routing && go test .`. Edit `exercise.go`. The reference is `solution.go.txt`, kept out of the build so the starter compiles. To try it, copy it over `exercise.go`.

The concurrency lessons run with the race detector in `npm run verify` (`go test -race`). Run with `-race` yourself when you are done.

## Why these ten

They cover the failure-prone parts of a service: input at the boundary, identity, load control, caching, partial failure and concurrency. The language changes the shape of the solution (Go returns errors and uses goroutines and channels, Python raises exceptions and uses `asyncio`), but the contract and the tests are the same.

For larger systems (a WebSocket server, a DNS server, a Raft node) use the [projects](../docs/projects.md). Their specifications describe byte formats and protocol rules, so you can build them in Python or Go as well, using the Node.js acceptance suites as a reference for what behavior to expect.
