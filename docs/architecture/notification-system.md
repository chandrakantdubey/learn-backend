# Notification system

## Requirements

- Send email, SMS and push notifications triggered by events from other services.
- Respect user preferences, quiet hours and opt-outs.
- At-least-once delivery with deduplication, retries, and delivery status.
- Handle bursts (a marketing campaign of millions) without delaying transactional messages such as password resets.

## Flow

1. Producers publish an event (`order.shipped`) with a stable `eventId` through an outbox ([lesson 09.05](../../tracks/node/09-reliability/05-outbox-and-inbox)).
2. The **notification service** looks up the template and the recipient's preferences, then creates one message per channel.
3. Messages go into **per-channel queues**, separate by priority (transactional, bulk).
4. **Workers** per channel render the template and call the provider (SMTP, SMS gateway, push service).
5. Providers report delivery, bounces and complaints via webhooks ([lesson 07.07](../../tracks/node/07-security/07-signed-webhooks)). The service records status and suppresses bad addresses.

## Data model

- `preferences(user_id, channel, topic, enabled, quiet_hours)`
- `notifications(id, user_id, channel, template, payload, status, attempts, created_at)` with a unique key on `(event_id, user_id, channel)` for deduplication.
- `suppressions(address, reason)`.

## Reliability

- Workers acknowledge a queue message only after the provider accepts. Duplicates are possible, so use the provider's idempotency key where available.
- Retry with exponential backoff and jitter. After N attempts move the message to a dead letter queue ([lesson 09.01](../../tracks/node/09-reliability/01-job-queue)).
- Circuit breaker per provider ([lesson 09.02](../../tracks/node/09-reliability/02-circuit-breaker)) and a fallback provider.
- Rate limit per provider and per recipient so a bug cannot send 1,000 emails to one person.

## Scaling

Queues decouple spikes from workers. Scale workers by queue depth. Keep bulk and transactional traffic on separate queues and worker pools so a campaign cannot starve password resets. Batch push sends where the provider supports it.

## Trade-offs

At-least-once with deduplication is simpler and safer than attempting exactly-once. Storing every notification costs space but gives support and audit. Scheduled and digest messages need a scheduler (see [job scheduler](job-scheduler.md)).

Projects to build parts: [smtp-mail](../../projects/smtp-mail/README.md), [cron-scheduler](../../projects/cron-scheduler/README.md).
