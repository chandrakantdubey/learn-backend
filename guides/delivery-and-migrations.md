# Delivery and migrations

Practice: [lesson 06.08](../tracks/node/06-databases/08-migrations), [lesson 09.04](../tracks/node/09-reliability/04-graceful-shutdown), [lesson 10.03](../tracks/node/10-operations/03-health-checks). Further reading: [Cloud, containers and delivery resources](../docs/learning-resources/cloud-containers-and-delivery.md).

## Pipeline

1. Commit triggers lint, unit and integration tests, and the build.
2. Build one artifact (container image) and promote the same artifact through environments. Never rebuild per environment.
3. Deploy to staging, run smoke tests.
4. Release to production gradually and watch the metrics.

Keep the main branch releasable. Small, frequent changes are easier to review and to roll back than large ones.

*Figure: one artifact is built once and promoted through every environment. The same image that passed staging is the one that runs in production.*

```mermaid
flowchart LR
    C["commit"] --> CI["lint, tests, build"]
    CI --> IMG["image v1.42 (built once)"]
    IMG --> STG["staging + smoke tests"]
    STG --> CAN["production canary 5%"]
    CAN --> ALL["production 100%"]
    CAN -- "metrics worse" --> RB["roll back"]
```

## Release strategies

| Strategy | How | Trade-off |
|---|---|---|
| Rolling | replace instances a few at a time | simple, two versions run together |
| Blue/green | switch traffic between two full environments | fast rollback, double capacity |
| Canary | send a small share of traffic to the new version, compare metrics | needs good metrics and automation |
| Feature flags | ship code dark, enable per user or percentage | decouples deploy from release; remove old flags |

Two versions always run together during a rollout, so every change must be backward compatible with the previous version.

*Figure: a canary release sends a small share of traffic to the new version and compares its metrics with the old one before going further.*

```mermaid
flowchart LR
    LB["load balancer"] -- "95%" --> V1["version 1"]
    LB -- "5%" --> V2["version 2 (canary)"]
    V1 --> M["compare error rate<br>and latency"]
    V2 --> M
    M -- "same or better" --> UP["raise to 25%, 50%, 100%"]
    M -- "worse" --> DOWN["send 0% to version 2"]
```

## Database migrations without downtime

Use **expand and contract**:

1. **Expand**: add the new column or table (nullable, or with a default that does not rewrite the table).
2. Deploy code that writes both old and new, and reads the old.
3. Backfill existing rows in batches.
4. Deploy code that reads the new.
5. **Contract**: stop writing the old, then drop it in a later release.

Rules:

- Never rename or drop a column in the same release that stops using it.
- Adding an index: use the online form (`CREATE INDEX CONCURRENTLY` in PostgreSQL).
- Long locks block traffic. Set a lock timeout, and run big backfills in small batches with pauses.
- Migrations are versioned, ordered and run once. Test them against production-sized data.
- Rolling back code is easy. Rolling back data is not, so keep the previous schema usable by the previous code.

*Figure: a column rename done with expand and contract takes several releases, and each release still works with the previous one.*

```mermaid
sequenceDiagram
    participant R1 as Release 1
    participant R2 as Release 2
    participant R3 as Release 3
    participant DB as Database
    R1->>DB: add column full_name (nullable)
    R1->>DB: write name and full_name
    R1->>DB: backfill full_name in batches
    R2->>DB: read full_name, still write both
    R3->>DB: stop writing name
    Note over DB: a later release drops name
```

## Configuration and secrets

- Configuration comes from the environment ([lesson 03.01](../tracks/node/03-node/01-config-from-env)). Validate at startup and fail fast.
- Secrets live in a secret manager, are rotated, and never appear in images, logs or the repository.

## Rollback

Decide the rollback trigger before release (error rate above X, latency above Y). Automate it where you can. Practice it. Document the steps in the [runbook](../docs/templates/runbook.md).
