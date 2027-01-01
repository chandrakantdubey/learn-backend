# Async Work and Messaging

Background jobs and messages move work across time or process boundaries. They improve responsiveness and isolate workloads, but introduce delayed failure, duplicates, ordering questions, backpressure and operational recovery. A queue does not remove those problems; it makes them explicit.

## Learning outcomes

- Decide whether work belongs in the request or a background worker.
- Model job states and retry behavior, including duplicate delivery.
- Explain the gap between a database commit and message publication.
- Design shutdown, overload and terminal-failure handling.

## When to use a worker

Keep work in the request when the result is needed immediately and the operation fits the request's latency and resource budget. Move work to a worker when it is slow, bursty, independently retryable, scheduled or expensive, and the user can accept an asynchronous result. Return a durable operation or job identifier and define how the client observes progress and failure.

Do not enqueue just to hide a slow operation. Define who owns the job, how long it may run, what cancellation means, which data must be retained and how operators can inspect or replay it.

## Job state and delivery guarantees

Model lifecycle states explicitly, for example `queued → running → succeeded` or `queued → running → retry_wait → running → failed`. Store attempt count, timestamps, safe error category and next-attempt time. Define what happens if the worker dies between performing the side effect and acknowledging the message.

Most practical brokers and worker systems provide at-least-once delivery: a message can be delivered again after a timeout, crash or lost acknowledgement. Design the handler to be idempotent. Common approaches include:

- a unique job/event identifier recorded with the result;
- a database unique constraint for the logical operation;
- an idempotency key passed to a downstream provider that supports it;
- compare-and-set state transitions so an old attempt cannot overwrite a newer result.

“Exactly once” is not a general end-to-end property across a database, broker and external provider. State precisely which boundary deduplicates and what happens when the outcome is ambiguous.

*Figure: a job moves through explicit states. Delivery is at least once, so the handler must be idempotent, and the state records why a job stopped.*

```mermaid
stateDiagram-v2
    [*] --> Queued
    Queued --> Running: worker claims
    Running --> Succeeded: handler ok
    Running --> RetryWait: transient error
    RetryWait --> Queued: backoff elapsed
    Running --> DeadLetter: permanent error or attempts used
    Succeeded --> [*]
```

## Retry policy and poison messages

Retry only failures that may succeed later, such as a bounded network timeout or temporary dependency unavailability. Do not endlessly retry invalid input, permission failures or permanent business rejection. Use bounded attempts or an overall deadline, exponential backoff with jitter, and a retry budget that protects the dependency during an outage. Honor provider retry guidance when appropriate.

After the retry budget is exhausted, record a terminal failure and send the item to a dead-letter or review path with enough context to diagnose it safely. Redact secrets and personal data. A replay procedure should verify the underlying issue is fixed and preserve deduplication identifiers; blindly replaying can repeat a charge or notification.

## Publishing database changes

If a committed database change must create a message, direct dual writes can lose one side. The transactional outbox pattern records the domain change and an outbox row in one database transaction. A publisher claims pending rows, sends them, and records progress. Publishing can repeat if it crashes after send but before marking delivered, so consumers still deduplicate. Define retention, cleanup, ordering key and alerting for a growing backlog.

For consumers that change local state, record the consumed event identifier in the same local transaction as the state change. This inbox/deduplication record makes repeated deliveries safe at that boundary. Cross-service business workflows often need a saga or explicit compensation; a chain of local transactions is not a single ACID transaction.

*Figure: the outbox pattern: the business change and the event are one transaction, and a relay publishes the event afterwards, so a crash can delay an event but never lose it or invent one.*

```mermaid
sequenceDiagram
    participant API
    participant DB as Database
    participant R as Relay
    participant B as Broker
    API->>DB: BEGIN, update order, insert outbox row, COMMIT
    R->>DB: read unsent outbox rows
    R->>B: publish order.paid
    B-->>R: ack
    R->>DB: mark row sent
    Note over R,B: a crash before mark sent means<br>one more publish: consumers dedupe
```

## Backpressure, ordering and shutdown

- Bound queue depth, concurrency, payload size, processing time and per-tenant usage.
- Scale workers based on useful demand and dependency capacity; more concurrency can worsen an outage.
- Promise ordering only for a defined key/partition if the broker and design preserve it; global ordering limits throughput.
- Propagate cancellation and deadlines where supported; stop accepting new work during shutdown, finish or safely release active work, then acknowledge only completed work.
- Make handlers safe to restart after process termination and deploy schema changes compatibly with queued old messages.
- Track queue age and oldest-message age, not just count; stuck work can be invisible in a low-volume queue.

*Figure: a bounded queue pushes back on producers when workers fall behind. Memory stays flat and latency stays bounded.*

```mermaid
flowchart LR
    P["producers"] -- "enqueue, wait when full" --> Q[["bounded queue"]]
    Q --> W["N workers"]
    W --> D[("downstream")]
    Q -- "full" --> BP["producer slows down<br>or returns 503"]
```

## Practice lab: receipt generation

After an order is placed, enqueue receipt generation. Make the order commit and event intent atomic. Have a worker create a receipt and record completion. Simulate duplicate delivery, worker termination after the side effect but before acknowledgement, temporary email failure and a permanently invalid address. Define retry, terminal state, customer-visible status, operator recovery and shutdown behavior.

## Completion check

Show the job state machine, delivery assumption, idempotency boundary, retry schedule and terminal failure path. Reproduce duplicate delivery without duplicate business effect. Explain how a database commit becomes a message, how old queued payloads remain compatible during deployment, and what metric or alert detects a growing or stuck backlog.

## Primary references

- [AWS Prescriptive Guidance: transactional outbox pattern](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)
- [RabbitMQ: acknowledgements and publisher confirms](https://www.rabbitmq.com/docs/confirms)
- [Kafka: message delivery semantics](https://kafka.apache.org/documentation/#semantics)
- [PostgreSQL: transactions](https://www.postgresql.org/docs/current/tutorial-transactions.html)
- [OpenTelemetry: messaging semantic conventions](https://opentelemetry.io/docs/specs/semconv/messaging/)
