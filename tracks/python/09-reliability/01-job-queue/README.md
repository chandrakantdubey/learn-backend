# Job queue with retries and a dead-letter list

Background work must survive crashes and bad jobs. A queue hands out a job under a **visibility timeout**: if the worker neither acknowledges nor reports failure in time, the job becomes available again. Failures retry with exponential backoff. After too many attempts the job goes to a **dead-letter** list for a human to inspect, instead of retrying forever.

## Your task

`JobQueue(max_attempts, base_delay, visibility, now)` where `now()` returns seconds.

- `enqueue(payload)` returns an integer job id (1, 2, 3, ...).
- `reserve()` returns `{"id", "payload", "attempts"}` for the oldest job (lowest id) that is ready, or `None`. It counts one attempt, so the first reservation has `attempts == 1`, and hides the job until `now + visibility`.
  - Before choosing, any reserved job whose deadline has passed (`now >= deadline`) is released: it becomes ready at once, or goes to the dead-letter list with error `"timeout"` if it already used `max_attempts`.
- `ack(job_id)` removes a reserved job. Raise `KeyError` if the job is not currently reserved.
- `nack(job_id, error="")` reports failure of a reserved job. If it has used `max_attempts` it moves to the dead-letter list with that error. Otherwise it is ready again at `now + base_delay * 2 ** (attempts - 1)`. Raise `KeyError` if not reserved.
- `dead()` returns the dead-letter list in the order jobs died, each `{"id", "payload", "attempts", "error"}`.
- `pending` is the number of jobs that are neither acknowledged nor dead.

## Run

```bash
npm run py -- check 09.01
```

Background: [JavaScript version](../../../node/09-reliability/01-job-queue/README.md), [async work and messaging](../../../../guides/async-work-and-messaging.md).
