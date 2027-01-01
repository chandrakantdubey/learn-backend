# Study plan

The course has 13 modules and 17 projects, with 62 Node.js lessons, 62 Python lessons and 55 Go lessons. The weeks below use the Node.js lesson ids, which are the same in every language, so follow the same plan in Python or Go. Plan on 1 to 3 hours per lesson. The table is a suggested 10-week pace for the lessons; take longer where the tests keep failing. A projects track follows.

| Week | Module | Guide to read alongside | Goal |
|---|---|---|---|
| 1 | [01 JavaScript for backend](../tracks/node/01-javascript) and [02 Async](../tracks/node/02-async) | [Node runtime](../guides/node-runtime-guide.md) | Write code that handles hostile input, concurrency and cancellation |
| 2 | [03 Node.js runtime](../tracks/node/03-node) | [Node runtime](../guides/node-runtime-guide.md) | Use config, files, streams, events and binary framing correctly |
| 3 | [04 HTTP](../curriculum/http/README.md) (01-04) | [HTTP server](../guides/node-http-server-guide.md), [HTTP contracts](../guides/http-and-api-contracts.md) | Read and write HTTP by hand; build a router and body parser |
| 4 | [04 HTTP](../curriculum/http/README.md) (05-07) | [Express](../guides/express-production-guide.md) | Build a mini framework; negotiate content and caching |
| 5 | [05 API design](../curriculum/api-design/README.md) | [HTTP contracts](../guides/http-and-api-contracts.md) | Validate, paginate, filter, make writes idempotent and rate limited |
| 6 | [06 Databases](../curriculum/databases/README.md) (01-05) | [Data and transactions](../guides/data-and-transactions.md) | Query, model with constraints, avoid SQL injection |
| 7 | [06 Databases](../curriculum/databases/README.md) (06-08) | [Data and transactions](../guides/data-and-transactions.md) | Transactions, indexes, migrations |
| 8 | [07 Security](../curriculum/security/README.md) | [Identity and authorization](../guides/identity-and-authorization.md) | Passwords, sessions, tokens, authorization, SSRF/CORS/CSRF defenses |
| 9 | [08 Testing](../curriculum/testing/README.md) and [09 Reliability](../curriculum/reliability/README.md) | [Async work](../guides/async-work-and-messaging.md), [Testing and operations](../guides/testing-observability-operations.md) | Test for bugs, design for failure |
| 10 | [10 Operations](../curriculum/operations/README.md), then the [Reservation API](../projects/reservation-api/README.md) | [Testing and operations](../guides/testing-observability-operations.md) | Observe a service and ship your first project |

After week 10, continue with [11 Distributed systems](../curriculum/distributed/README.md), [12 Performance](../curriculum/performance/README.md) and [13 AI backends](../curriculum/ai/README.md), reading [distributed systems](../guides/distributed-systems.md) and [performance engineering](../guides/performance-engineering.md) and [AI backends](../guides/ai-backends.md) alongside. Then read the [architecture write-ups](architecture/README.md) and pick a [learning-resources](learning-resources/README.md) topic that matches what you are building.

Prefer Python or Go? Follow the same weeks in the [Python](../tracks/python/README.md) or [Go](../tracks/go/README.md) track: module 01 to 03 cover that language, and modules 04 to 13 use the same ids. Doing a module in a second language afterwards is a fast way to see how each language models errors, time and concurrency.

*Figure: ten weeks of lessons in one language, then the extra modules, then projects. A second language is optional and fastest after the first pass.*

```mermaid
flowchart LR
    W1["weeks 1-2<br>modules 01-03<br>the language"] --> W3["weeks 3-5<br>HTTP and API design"]
    W3 --> W6["weeks 6-8<br>databases and security"]
    W6 --> W9["weeks 9-10<br>testing, reliability, operations"]
    W9 --> X["modules 11-13<br>distributed, performance, AI"]
    X --> P["projects track<br>weeks 11+"]
    W9 -. "optional" .-> L2["same modules in<br>a second language"]
```

## Projects track

After the lessons, work through projects at your own pace. [docs/projects.md](projects.md) lists prerequisites and time estimates. A balanced route of about 12 weeks:

| Weeks | Projects | What it adds |
|---|---|---|
| 11-12 | [redis-server](../projects/redis-server/README.md), [websocket-server](../projects/websocket-server/README.md) | incremental binary and text parsing over TCP |
| 13-14 | [reverse-proxy](../projects/reverse-proxy/README.md), [dns-server](../projects/dns-server/README.md) | streaming, failure handling, UDP and binary formats |
| 15-16 | [auth-service](../projects/auth-service/README.md) | the identity stack end to end |
| 17-18 | [billing](../projects/billing/README.md), [cron-scheduler](../projects/cron-scheduler/README.md), [smtp-mail](../projects/smtp-mail/README.md) | money, time and email |
| 19-20 | [kv-store](../projects/kv-store/README.md), [mini-git](../projects/mini-git/README.md), [search-engine](../projects/search-engine/README.md) | storage and retrieval |
| 21-22 | [llm-client](../projects/llm-client/README.md), [order-book](../projects/order-book/README.md) | streaming APIs, financial correctness |
| 23-24 | [raft-consensus](../projects/raft-consensus/README.md) | consensus, quorums and crash recovery |
| 25-26 | [interpreter](../projects/interpreter/README.md), [multiplayer-game](../projects/multiplayer-game/README.md) | language implementation and real-time systems |

## Mastery check

For any feature you build, you should be able to explain:

- its contract: inputs, outputs, error cases;
- where untrusted input is validated and where authorization is enforced;
- how state changes safely under concurrency, retries and partial failure;
- how you would test the failure paths;
- what you would look at in production when it misbehaves.
