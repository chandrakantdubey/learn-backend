# A job queue with retries and a dead-letter list

Slow or unreliable work (sending email, resizing an image, calling a partner API) should not run inside the request. The request enqueues a job and returns; a worker processes it later. Queues change the failure model: jobs can run twice, run late, or fail forever.

<!-- diagram:09-reliability/01-job-queue -->
*Figure: a job is hidden while a worker holds it. An ack removes it, a nack or an expired visibility timeout makes it ready again after a backoff, and after the last attempt it moves to the dead-letter list.*

```mermaid
stateDiagram-v2
    [*] --> Ready: enqueue
    Ready --> Reserved: reserve (attempts + 1)
    Reserved --> Done: ack
    Reserved --> Backoff: nack, attempts left
    Reserved --> Ready: visibility timeout, attempts left
    Backoff --> Ready: base x 2^(attempts - 1) elapsed
    Reserved --> Dead: nack or timeout on the last attempt
    Done --> [*]
    Dead --> [*]
```
<!-- /diagram:09-reliability/01-job-queue -->

## Concepts

- **At-least-once**: if a worker crashes mid-job, the job runs again. Handlers must be idempotent (lesson 05.04).
- **Concurrency limit**: process at most N jobs at a time so a burst cannot exhaust the database pool or the downstream API.
- **Retries with backoff**: transient failures get another attempt after a delay; waiting jobs must not occupy a worker slot.
- **Dead-letter list**: after `maxAttempts` failures a job goes to a place a human can inspect and replay. Dropping it silently loses data; retrying it forever blocks the queue and burns resources (a "poison message").
- **Backpressure**: an unbounded in-memory queue is a memory leak under load. Real systems bound it and reject or persist.
- In production use a durable broker (SQS, RabbitMQ, Redis streams, a database table). The behavior you build here is what those provide.

## Your task

`createQueue({ handler, concurrency = 1, maxAttempts = 3, backoffMs = (attempt) => 100 * 2 ** (attempt - 1), sleep, maxPending = Infinity })`:

- `add(payload)` returns a job id (`1`, `2`, ...). If more than `maxPending` jobs are waiting (not yet started), throw `Error` with `code: 'QUEUE_FULL'`.
- Jobs start in FIFO order, with at most `concurrency` handler calls running. `handler(payload, { attempt, id })` gets `attempt` starting at `1`.
- On failure: if `attempt < maxAttempts`, wait `await sleep(backoffMs(attempt))` **without holding a worker slot**, then put the job back at the end of the line (its next attempt). Otherwise push `{ id, payload, error, attempts }` onto `deadLetters`.
- `drain()` resolves when no job is pending, running or waiting for a retry.
- `stats()` returns `{ pending, running, waiting, completed, dead }`.

## Run

```bash
npm run check -- 09.01
```

## Going deeper

[Async work and messaging](../../../../guides/async-work-and-messaging.md), [Testing, observability and operations](../../../../guides/testing-observability-operations.md).
