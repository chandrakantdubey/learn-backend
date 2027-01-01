# Messaging and event-driven design

Queues and logs decouple producers from consumers in time and rate. They also move failure modes around: duplicates, reordering, poison messages, lag and the question of who owns consistency across systems.

## What to learn, in order

1. Queues versus logs versus pub/sub: delivery semantics, retention, consumer groups, ordering guarantees.
2. Delivery guarantees: at-most-once, at-least-once, "exactly-once" and what it really means; acknowledgements and visibility timeouts.
3. Idempotent consumers and deduplication; poison messages and dead-letter queues; retries with backoff.
4. Ordering and partitioning: ordering keys, partition counts, hot partitions, rebalancing.
5. Reliable publication: the outbox pattern, change data capture, two-phase commit's costs.
6. Workflows: sagas (choreography versus orchestration), compensation, durable execution engines.
7. Event design: events versus commands, schemas and evolution, event sourcing and CQRS, and their operational costs.
8. Backpressure and flow control: bounded queues, lag as an SLI, autoscaling consumers.

## Official documentation

- [Apache Kafka documentation](https://kafka.apache.org/documentation/), [RabbitMQ tutorials](https://www.rabbitmq.com/tutorials), [RabbitMQ acknowledgements and confirms](https://www.rabbitmq.com/docs/confirms), [Amazon SQS developer guide](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/welcome.html), [NATS documentation](https://docs.nats.io/), [Redis streams](https://redis.io/docs/latest/develop/data-types/streams/), [BullMQ](https://docs.bullmq.io/).
- [CloudEvents](https://cloudevents.io/) (a common event envelope) and [AsyncAPI](https://www.asyncapi.com/docs).
- [Debezium documentation](https://debezium.io/documentation/) (change data capture) and [Temporal documentation](https://docs.temporal.io/) (durable workflows).

## Patterns and long reads

- [Designing Event-Driven Systems](https://www.confluent.io/designing-event-driven-systems/) (Ben Stopford, free book).
- [What do you mean by "Event-Driven"?](https://martinfowler.com/articles/201701-event-driven.html) (Martin Fowler).
- [Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html), [Saga](https://microservices.io/patterns/data/saga.html) and [Idempotent consumer](https://microservices.io/patterns/communication-style/idempotent-consumer.html) (microservices.io), and the [AWS prescriptive guidance on the outbox](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html).
- [Enterprise Integration Patterns](https://www.enterpriseintegrationpatterns.com/).
- [You cannot have exactly-once delivery](https://bravenewgeek.com/you-cannot-have-exactly-once-delivery/) and [Life beyond distributed transactions](https://queue.acm.org/detail.cfm?id=3025012).

## Practice in this repository

- Lessons: [09.01 job queue with dead letters](../../tracks/node/09-reliability/01-job-queue), [09.05 outbox and inbox](../../tracks/node/09-reliability/05-outbox-and-inbox), [07.07 signed webhooks](../../tracks/node/07-security/07-signed-webhooks), [05.04 idempotency keys](../../tracks/node/05-api-design/04-idempotency).
- Projects: [smtp-mail](../../projects/smtp-mail/README.md), [billing](../../projects/billing/README.md), [cron-scheduler](../../projects/cron-scheduler/README.md).
- Guide: [async work and messaging](../../guides/async-work-and-messaging.md).
- Architecture: [notification system](../architecture/notification-system.md), [job scheduler](../architecture/job-scheduler.md).
