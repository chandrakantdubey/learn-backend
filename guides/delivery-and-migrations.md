# Delivery and migrations

Practice: [lesson 06.08](../tracks/node/06-databases/08-migrations), [lesson 09.04](../tracks/node/09-reliability/04-graceful-shutdown), [lesson 10.03](../tracks/node/10-operations/03-health-checks). Further reading: [Cloud, containers and delivery resources](../docs/learning-resources/cloud-containers-and-delivery.md).

## Pipeline

1. Commit triggers lint, unit and integration tests, and the build.
2. Build one artifact (container image) and promote the same artifact through environments. Never rebuild per environment.
3. Deploy to staging, run smoke tests.
4. Release to production gradually and watch the metrics.

Keep the main branch releasable. Small, frequent changes are easier to review and to roll back than large ones.

## Release strategies

| Strategy | How | Trade-off |
|---|---|---|
| Rolling | replace instances a few at a time | simple, two versions run together |
| Blue/green | switch traffic between two full environments | fast rollback, double capacity |
| Canary | send a small share of traffic to the new version, compare metrics | needs good metrics and automation |
| Feature flags | ship code dark, enable per user or percentage | decouples deploy from release; remove old flags |

Two versions always run together during a rollout, so every change must be backward compatible with the previous version.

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

## Configuration and secrets

- Configuration comes from the environment ([lesson 03.01](../tracks/node/03-node/01-config-from-env)). Validate at startup and fail fast.
- Secrets live in a secret manager, are rotated, and never appear in images, logs or the repository.

## Rollback

Decide the rollback trigger before release (error rate above X, latency above Y). Automate it where you can. Practice it. Document the steps in the [runbook](../docs/templates/runbook.md).
