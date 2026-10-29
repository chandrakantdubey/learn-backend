# Backend Fundamentals Reference

Use this page to choose a focused reference while working through the [learning plan](../curriculum/16-week-learning-plan.md). It replaces a long day-by-day note dump with short guides organized around the decisions a backend engineer must make and verify.

## Study path

1. Start with [HTTP and API contracts](http-and-api-contracts.md): define what clients may send and what they can rely on.
2. Continue with [data and transactions](data-and-transactions.md): make state changes valid under concurrency and failure.
3. Study [identity and authorization](identity-and-authorization.md): establish who is acting and which exact resources and actions they may access.
4. Add [async work and messaging](async-work-and-messaging.md): move slow or retryable work across process boundaries without losing correctness.
5. Finish with [testing, observability and operations](testing-observability-operations.md): demonstrate behavior, diagnose failures and recover safely.

Use the [guide index](README.md) for practice labs, completion evidence and links to deeper companion repositories.

## Pick a primary stack

Choose one runtime and framework for a project. Python with FastAPI and TypeScript with Express are both suitable learning paths in this repository. Learn the concepts once, then compare one small implementation in the other stack if the comparison answers a real question. Do not add multiple databases, queues or frameworks to a project just to collect tools.

The [Node.js runtime guide](node-runtime-guide.md), [raw HTTP server guide](node-http-server-guide.md) and [Express production guide](express-production-guide.md) go deeper into the Node path. For language and database fundamentals, use [learn-js-ts](https://github.com/chandrakantdubey/learn-js-ts), [learn-python](https://github.com/chandrakantdubey/learn-python), [learn-sql](https://github.com/chandrakantdubey/learn-sql) and [learn-docker](https://github.com/chandrakantdubey/learn-docker).

## Keep the learning evidence

For each project milestone, write down:

- the user or system requirement and the invariant it implies;
- the boundary where input is validated and where authorization is enforced;
- the normal result and the observable response to expected failures;
- the tests or repeatable manual checks that support the behavior;
- the operational signal and recovery action for a production failure;
- the trade-off you chose and what would make you revisit it.

These notes make progress visible without arbitrary page counts, tool checklists or coverage percentages.
