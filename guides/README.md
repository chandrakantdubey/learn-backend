# Deep-dive guides

Reference notes that explain the *why* behind the lessons. Each lesson links to its guide; read the guide when you want the full mental model, failure modes and trade-offs.

## Concept guides

| Guide | Covers | Practice it in |
|---|---|---|
| [HTTP and API contracts](http-and-api-contracts.md) | methods, status codes, error shape, retries, conditional requests, compatibility | lessons [04](../lessons/04-http), [05](../lessons/05-api-design) |
| [Data and transactions](data-and-transactions.md) | constraints, transaction boundaries, concurrency, migrations | lessons [06](../lessons/06-databases) |
| [Identity and authorization](identity-and-authorization.md) | authentication, sessions and tokens, resource-level access control | lessons [07](../lessons/07-security) |
| [Async work and messaging](async-work-and-messaging.md) | queues, retries, duplicate delivery, ordering, outbox | lessons [02](../lessons/02-async), [09](../lessons/09-reliability) |
| [Testing, observability and operations](testing-observability-operations.md) | test strategy, logs/metrics/traces, health, runbooks | lessons [08](../lessons/08-testing), [10](../lessons/10-operations) |

## Node.js references

Long references to read in sections, not front to back.

- [Node.js runtime](node-runtime-guide.md): event loop, modules, streams, workers, diagnostics.
- [Raw HTTP server](node-http-server-guide.md): `node:http` below any framework.
- [Express in production](express-production-guide.md): routing, middleware, errors, security and deployment with Express.
