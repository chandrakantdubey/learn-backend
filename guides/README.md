# Backend Guides

These notes build from an HTTP request to a service that can be operated and recovered. Read them in order, or use the [16-week learning plan](../curriculum/16-week-learning-plan.md) to connect each topic to a project milestone.

| Guide | What you should be able to do | Practice evidence |
|---|---|---|
| [HTTP and API contracts](http-and-api-contracts.md) | Define request, response, error, retry and compatibility behavior | OpenAPI contract plus success, invalid-input, conflict and conditional-update cases |
| [Data and transactions](data-and-transactions.md) | Encode invariants, choose transaction boundaries and evolve schemas safely | PostgreSQL schema, migration, concurrency case and failure-in-transaction evidence |
| [Identity and authorization](identity-and-authorization.md) | Authenticate a principal and authorize every resource and action | Threat model and positive/negative access matrix, including cross-user access |
| [Async work and messaging](async-work-and-messaging.md) | Make retries, duplicate delivery, ordering and recovery explicit | Worker design with idempotency, retry budget, terminal failure and shutdown behavior |
| [Testing, observability and operations](testing-observability-operations.md) | Prove behavior and diagnose and recover from failure | Focused test suite, telemetry plan, health semantics and a short runbook |

## Suggested use

For each guide, read the mental model first, then complete its lab using the service you are building. Keep the implementation in a separate practice repository; this repository intentionally contains Markdown study material only. Record the evidence listed under each guide's completion check. If you cannot demonstrate a point, revisit that concept before adding another technology.

## Companion material

- [Backend curriculum](../curriculum/16-week-learning-plan.md)
- [Official backend resources](../docs/resources.md)
- [Node.js runtime](node-runtime-guide.md), [raw HTTP server](node-http-server-guide.md) and [Express production](express-production-guide.md)
- [Full-stack engineering practices](https://github.com/chandrakantdubey/learn-fullstack)
- [SQL learning path](https://github.com/chandrakantdubey/learn-sql)
- [Docker learning path](https://github.com/chandrakantdubey/learn-docker)
