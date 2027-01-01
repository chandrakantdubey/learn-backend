# Job scheduler

## Requirements

- Run jobs at a given time or on a cron schedule, and run queued jobs as soon as workers are free.
- At-least-once execution. No job lost if a worker or scheduler node dies.
- Retries with backoff, timeouts, priorities, and visibility into status.
- Scale to millions of scheduled jobs.

## Components

- **Job store**: `jobs(id, run_at, status, attempts, payload, lease_until, partition)`.
- **Scheduler**: finds due jobs and moves them to the work queue.
- **Workers**: pull jobs, run them, report completion.
- **API**: create, cancel, inspect.

## Finding due jobs

- Poll an indexed query: `WHERE status = 'scheduled' AND run_at <= now() ORDER BY run_at LIMIT n`, with `FOR UPDATE SKIP LOCKED` so several schedulers do not take the same rows.
- At larger scale, use a hierarchical **timing wheel** in memory for near-term jobs and load jobs for the next few minutes from the store.
- Recurring jobs: compute the next run time when the current one is claimed, using the schedule definition ([project cron-scheduler](../../projects/cron-scheduler/README.md)).

## Leases

Workers do not own a job forever. Claiming a job sets `lease_until = now + timeout`. The worker extends the lease with heartbeats for long jobs. If the lease expires, another worker can take the job. This handles crashes at the cost of running a job twice if a worker was only slow, so **jobs must be idempotent** ([lesson 09.01](../../tracks/node/09-reliability/01-job-queue)).

Use fencing tokens if a job writes to shared state: a stale worker's writes are rejected.

## Retries

Exponential backoff with jitter, a maximum attempts count, then a dead letter state for inspection. Distinguish retryable errors (timeouts, 503) from permanent ones (validation).

## Scaling and partitioning

- Partition jobs by `hash(id) % P`. Each scheduler instance owns a set of partitions, assigned via leases or a coordination service, so only one scans each partition.
- Workers scale by queue depth. Keep per-tenant concurrency limits so one tenant cannot consume all workers.
- Clock skew matters for `run_at`: use the database clock for comparisons.

## Failure modes

- Scheduler down: due jobs run late. Run several schedulers, and alert on "oldest due job age".
- Thundering herd at the top of the hour: add jitter to recurring jobs.
- Missed runs after downtime: decide per job whether to run once, run all, or skip.

## Trade-offs

A database-backed scheduler is simple and durable up to thousands of jobs per second. Beyond that, use a log-based queue with delayed delivery.
