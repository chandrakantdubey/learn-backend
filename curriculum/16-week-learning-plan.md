# Backend Engineering: 16-Week Learning Path

A project-led route from language fundamentals to a service that can be tested, operated and explained. The week numbers are planning guides, not deadlines. Spend extra time where your evidence is weak.

This plan assumes basic programming familiarity. Start with the [backend environment setup](../docs/environment-setup.md), then keep implementation code in a separate practice project; this repository contains Markdown study material only.

## Choose a small, consistent stack

Pick one main path for the capstone:

- **TypeScript:** Node.js and Express, with PostgreSQL.
- **Python:** Python and FastAPI, with PostgreSQL.

Use one framework, one relational database and one deployment path. Learn the underlying contracts and trade-offs before adding another tool. Redis, a message broker, Kubernetes and AI integration are optional extensions for a project that needs them; they are not prerequisites for backend competence.

Use the [backend guide index](../guides/README.md) as the concept map. The [official resource list](../docs/resources.md) links to maintained documentation. For the language and companion paths, use [learn-js-ts](https://github.com/chandrakantdubey/learn-js-ts), [learn-python](https://github.com/chandrakantdubey/learn-python), [learn-sql](https://github.com/chandrakantdubey/learn-sql), [learn-dsa](https://github.com/chandrakantdubey/learn-dsa) and [learn-docker](https://github.com/chandrakantdubey/learn-docker).

## Weekly sequence

| Week | Focus | Build or investigate | Evidence to keep |
|---|---|---|---|
| 1 | Language foundations | Build a small CLI with a few domain operations and validated input in your chosen language. | Explain the data types, control flow and errors used; show normal and malformed-input examples. |
| 2 | Runtime and async work | Add modules, configuration, file or network I/O, and focused tests. Compare blocking and asynchronous work in your runtime. | A short runtime note, test cases and one observed failure path. |
| 3 | Data structures and debugging | Solve a few representative problems; connect maps, queues, heaps or graphs to a real backend use. | Correctness cases, complexity explanation and one debugging note. Use the [DSA path](https://github.com/chandrakantdubey/learn-dsa) without a quota. |
| 4 | Networking and HTTP | Inspect requests and responses, then build or trace one minimal local endpoint. | Captured success and error exchanges; identify method, status, headers and body. |
| 5 | Framework and API boundary | Implement one resource with routing, runtime validation and consistent errors. | A documented request/response contract and tests for valid, invalid and missing-resource cases. |
| 6 | API behavior | Define pagination, filtering, update semantics, compatibility and safe error details for that resource. | An OpenAPI fragment or equivalent contract, plus examples clients can rely on. |
| 7 | Relational modeling | Design a PostgreSQL schema for the capstone domain; use constraints and a migration. | Schema diagram or table notes; explain keys, nullability and important constraints. Practice with [learn-sql](https://github.com/chandrakantdubey/learn-sql). |
| 8 | Transactions and concurrency | Implement one state-changing workflow and reproduce a race or failure during it. | A transaction boundary, invariant proof from database constraints, and a concurrency case. |
| 9 | Identity and access | Add authentication through a maintained library or identity provider, then authorize individual resources and actions. | A threat sketch and allow/deny matrix, including a cross-user or cross-tenant attempt. |
| 10 | Testing strategy | Test the important contracts, invariants and failure paths against appropriate boundaries. | Focused unit and integration evidence; use the real database for behavior that depends on database semantics. |
| 11 | Observability and operation | Add useful structured logs, a small set of metrics, health/readiness semantics and a recovery note. | One example incident trace from symptom to likely cause and recovery action. |
| 12 | Background work | Move one slow or retryable task behind a job boundary. Make duplicate submissions safe. | Job states, idempotency key or equivalent, bounded retries, timeout and terminal-failure behavior. |
| 13 | Messaging and recovery | If the workflow needs cross-service delivery, design duplicate handling and a transactional outbox; otherwise analyze the same failure without adding a broker. | A sequence diagram or written failure walkthrough for commit, publish, redelivery and recovery. |
| 14 | Packaging and release | Package the service reproducibly, validate configuration, handle shutdown and document a local release path. | Build/run instructions, health check, secret-handling note and a rollback or recovery plan. Use [learn-docker](https://github.com/chandrakantdubey/learn-docker) if using containers. |
| 15 | Capacity and performance | Measure one query or request path; inspect a query plan and bound a finite resource such as concurrency or response size. | Before/after measurement, a bottleneck explanation and the trade-off of the chosen fix. |
| 16 | Capstone review | Finish the smallest coherent service slice and present the design, evidence and known limits. | A reproducible demo, architecture sketch, test evidence, operational notes and a concise decision record. |

## Capstone: one workflow, end to end

Use the [Inventory Reservation API capstone](../projects/01-inventory-reservation-api.md) as a concrete path, or choose a domain with a comparable invariant such as scheduling appointments or managing team-owned documents. Keep the scope to one principal workflow and one primary database. Do not add real payments, personal data or public deployment just to make the exercise feel production-sized.

The service should demonstrate:

- A written API contract, runtime input validation and stable error behavior.
- Database constraints and a transaction that preserve the core invariant under competing requests.
- Authentication and resource-level authorization, including an explicit denied-access case.
- Tests for success, malformed input, conflict, dependency failure and duplicate/retried work where relevant.
- Bounded timeouts, concurrency and payload sizes for the resources the service owns.
- Logs and operational signals that help diagnose a failed request without exposing credentials or personal data.
- A repeatable local run path, configuration guidance and a recovery or rollback note.

Add a background worker, outbox, cache or broker only when it demonstrates a specific requirement or failure mode. If you add one, explain its consistency model, duplicate behavior and recovery path.

## Checkpoints

Pause at the end of each block and continue only when you can show the evidence:

- **Weeks 1–4 — foundations:** explain the runtime and follow a request through HTTP; reproduce and interpret a failure.
- **Weeks 5–8 — contracts and data:** show that validation, database constraints and transaction behavior agree on the business invariant.
- **Weeks 9–12 — security and reliability:** demonstrate denied access, failure-path tests and safe retry behavior for asynchronous work.
- **Weeks 13–16 — operating the service:** explain delivery/recovery choices, show a measured capacity decision and run the capstone from a clean local setup.

If a checkpoint fails, narrow the project and revisit the relevant guide. Do not compensate by adding more frameworks or infrastructure.

## Completion standard

For each important feature, be able to answer in your own words:

1. What contract does a caller rely on, including errors and retries?
2. Which input is untrusted, and where is it validated?
3. Which identity and resource policy controls access?
4. Which invariant must remain true under concurrency, and what enforces it?
5. What happens when a dependency is slow, unavailable or returns an ambiguous result?
6. What evidence shows the behavior works, and how would you diagnose it in operation?
7. What trade-off did you choose, and what would make you change it?

A finished project is not defined by the number of features or tools. It is finished when another person can reproduce the key behavior, inspect the evidence and understand the system's limits.

## Further study

- [Focused backend guides and practice labs](../guides/README.md)
- [Official language, protocol, database and operations resources](../docs/resources.md)
- [AI engineering path](https://github.com/chandrakantdubey/learn-ai) for an optional bounded model-backed feature
- [Full-stack path](https://github.com/chandrakantdubey/learn-fullstack) for optional browser-to-service integration
