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

*Figure: schedulers move due jobs from the job store to a work queue. Workers lease jobs, and the API lets clients create, cancel and inspect them.*

```mermaid
flowchart LR
    API["API: create, cancel, inspect"] --> STORE[("job store<br>run_at, status, lease_until")]
    S1["scheduler A<br>partitions 0-7"] --> STORE
    S2["scheduler B<br>partitions 8-15"] --> STORE
    S1 --> Q[["work queue"]]
    S2 --> Q
    Q --> W["workers<br>lease, heartbeat, finish"]
    W --> STORE
```

## Finding due jobs

- Poll an indexed query: `WHERE status = 'scheduled' AND run_at <= now() ORDER BY run_at LIMIT n`, with `FOR UPDATE SKIP LOCKED` so several schedulers do not take the same rows.
- At larger scale, use a hierarchical **timing wheel** in memory for near-term jobs and load jobs for the next few minutes from the store.
- Recurring jobs: compute the next run time when the current one is claimed, using the schedule definition ([project cron-scheduler](../../projects/cron-scheduler/README.md)).

## Leases

Workers do not own a job forever. Claiming a job sets `lease_until = now + timeout`. The worker extends the lease with heartbeats for long jobs. If the lease expires, another worker can take the job. This handles crashes at the cost of running a job twice if a worker was only slow, so **jobs must be idempotent** ([lesson 09.01](../../tracks/node/09-reliability/01-job-queue)).

Use fencing tokens if a job writes to shared state: a stale worker's writes are rejected.

*Figure: a worker holds a lease and extends it while it works. If it crashes, the lease expires and another worker takes the job, which is why every job must be idempotent.*

```mermaid
sequenceDiagram
    participant W1 as Worker 1
    participant DB as Job store
    participant W2 as Worker 2
    W1->>DB: claim job 9, lease_until = now + 30 s, token 5
    loop while working
        W1->>DB: extend lease
    end
    W1--xDB: crash, no more heartbeats
    Note over DB: lease expires
    W2->>DB: claim job 9, token 6
    W2->>DB: finish with token 6
    Note over DB: a late write from worker 1 with token 5 is rejected
```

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

*Figure: a job's lifecycle: scheduled until due, leased while running, then done, or retried with backoff until it lands in the dead state.*

```mermaid
stateDiagram-v2
    [*] --> Scheduled
    Scheduled --> Queued: run_at reached
    Queued --> Running: worker takes lease
    Running --> Done: finished
    Running --> Scheduled: failed, attempts left, backoff
    Running --> Queued: lease expired
    Running --> Dead: failed, no attempts left
    Scheduled --> Cancelled: cancel
    Done --> [*]
```

## Trade-offs

A database-backed scheduler is simple and durable up to thousands of jobs per second. Beyond that, use a log-based queue with delayed delivery.
