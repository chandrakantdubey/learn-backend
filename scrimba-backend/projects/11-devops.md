# Delivery and reliability — projects

[Project index](README.md) · [Related module](../modules/11-devops.md) · [Course overview](../README.md)

These are original course projects. Code fragments are starting/reference implementations; complete the milestones and verify each acceptance test in your lab.

## Project A — Containerize and deliver the inventory API

**Lessons:** 419–471. Reuse complete [Compose lab](../modules/11-devops.md#lesson-432). Create Dockerfile, .dockerignore, Compose for API/PostgreSQL, health endpoints, Node tests, formatter/lint/type checks as appropriate, and CI workflow. Do not publish credentials or expose local database port.

```bash
docker compose up --build -d
curl -fsS --max-time 5 http://127.0.0.1:3000/livez
curl -fsS --max-time 5 http://127.0.0.1:3000/readyz
curl -fsS --max-time 5 http://127.0.0.1:3000/api/products
docker compose logs --tail=30 api
```

**Milestones:** build reproducible image, run non-root, persist named DB volume, add CI validation and local smoke, record digest in release notes. **Acceptance:** clean checkout can build; tests fail on regression; readiness fails on DB outage while liveness remains meaningful; data survives recreate; graceful SIGTERM drains bounded work. Stretch: publish to own registry only from trusted branch, scan and pin verified digests, deploy to separate staging environment.

## Project B — Zero-downtime migration and incident drill

**Lessons:** 472–500. Add a title column to existing products.name while old and new app versions overlap. Simulate deployments locally and use test data. Create migration files 001_expand, 002_backfill, 003_contract (contract not executed until compatibility verified).

```sql
ALTER TABLE products ADD COLUMN title text;
WITH batch AS (
  SELECT id FROM products WHERE title IS NULL ORDER BY id LIMIT 100
)
UPDATE products p SET title=p.name
FROM batch WHERE p.id=batch.id AND p.title IS NULL;
SELECT COUNT(*) FROM products WHERE title IS NULL OR title IS DISTINCT FROM name;
```

Coordinate writers, reconcile, verify mismatch count zero, switch via flag, observe, then retire old code before contract. Include incident runbook: unhealthy DB, elevated 5xx, wrong artifact, rollback compatibility, backup/restore. **Acceptance:** old app works after expand; backfill safe to retry; no lost updates under concurrent writes (test with two DB clients); switch requires zero mismatches; rollback tested before contract; no destructive step during overlap. Stretch: add caching for content-hashed static assets and verify private endpoints use no-store.

## Submission checklist

- [ ] Reproducible setup and run instructions
- [ ] Implementation covers the stated contract
- [ ] Happy-path and negative tests pass
- [ ] Known limitations and trade-offs documented
- [ ] Additional observations recorded in the relevant lesson's My notes
