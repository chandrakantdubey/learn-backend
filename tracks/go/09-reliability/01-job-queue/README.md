# Job queue with retries and a dead-letter list

Background work must survive crashes and bad jobs. A queue hands out a job under a **visibility timeout**: if the worker neither acknowledges nor reports failure in time, the job becomes available again. Failures retry with exponential backoff. After too many attempts the job goes to a **dead-letter** list for a human to inspect, instead of retrying forever.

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

## Your task

`NewJobQueue(maxAttempts int, baseDelay, visibility float64, now func() float64) *JobQueue`. Times are seconds.

- `Enqueue(payload string) int` returns a job id (1, 2, 3, ...).
- `Reserve() (Job, bool)` returns `Job{ID, Payload, Attempts}` for the oldest job (lowest id) that is ready, or `false`. It counts one attempt, so the first reservation has `Attempts == 1`, and hides the job until `now + visibility`.
  - Before choosing, any reserved job whose deadline has passed (`now >= deadline`) is released: ready at once, or dead-lettered with error `"timeout"` if it already used `maxAttempts`.
- `Ack(id int) error` removes a reserved job. Return `ErrNotReserved` if the job is not currently reserved.
- `Nack(id int, reason string) error` reports failure of a reserved job. If it has used `maxAttempts` it moves to the dead-letter list with that reason. Otherwise it is ready again at `now + baseDelay * 2^(attempts-1)`. `ErrNotReserved` if not reserved.
- `Dead() []DeadJob` returns the dead-letter list in the order jobs died: `DeadJob{ID, Payload, Attempts, Error}`. Never nil.
- `Pending() int` counts jobs that are neither acknowledged nor dead.

## Run

```bash
npm run go -- check 09.01
```

Background: [JavaScript version](../../../node/09-reliability/01-job-queue/README.md), [async work and messaging](../../../../guides/async-work-and-messaging.md).
