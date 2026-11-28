# 11 — DevOps

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md)

82 lessons. Study the course chapter, then use the numbered lesson explanations and exercises as a detailed topic reference. Only **My notes** is reserved for your additions.

## Course chapter: ship and operate a backend service

### 1. The delivery lifecycle

Development, CI, delivery and operations form a feedback loop. Build once, test the artifact, promote that exact artifact between environments, observe its behavior and roll back or roll forward safely. Environment configuration and credentials must not be embedded in the artifact. Continuous integration tests changes early; continuous delivery keeps a release deployable; continuous deployment automatically promotes successful changes when policy allows.

```mermaid
flowchart LR
 C[Commit / PR] --> T[Lint, types, tests]
 T --> B[Build immutable image]
 B --> S[Deploy staging]
 S --> V[Smoke / integration checks]
 V --> P[Production approval or policy gate]
 P --> O[Rollout and monitor]
 O -->|Regression| R[Rollback or roll forward]
```

### 2. Container foundations and local service

An image is a filesystem plus metadata, assembled in layers; a container is a running instance of an image with a writable layer. Containers share a host kernel. Tags are mutable; digests refer to specific content. Volumes persist data independently of an individual container. Bind mounts expose host files. Resource constraints and non-root execution reduce blast radius, but containers alone are not a complete security boundary.

Create a new lab directory. Install Node, npm and Docker from trusted sources. The following small service uses PostgreSQL and provides separate liveness/readiness endpoints. Install express@5 and pg, set the package type to module, and commit package-lock.json in your lab.

```bash
mkdir inventory-deploy
cd inventory-deploy
npm init -y
npm pkg set type=module
npm install express@5 pg
npm pkg set 'scripts.start=node server.js' 'scripts.test=node --test'
```

```js
// app.js
import express from 'express';
export function makeApp(pool) {
  const app = express();
  app.disable('x-powered-by');
  app.get('/livez', (_, res) => res.json({ ok: true }));
  app.get('/readyz', async (_, res) => {
    try { await pool.query('SELECT 1 FROM products LIMIT 1'); res.json({ ok: true }); }
    catch { res.status(503).json({ ok: false }); }
  });
  app.get('/api/products', async (_, res) => {
    const { rows } = await pool.query(
      'SELECT id,name,price_cents FROM products ORDER BY id LIMIT 100');
    res.json({ items: rows });
  });
  app.use((_, res) => res.status(404).json({ error: 'Not found' }));
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    console.error(JSON.stringify({ event: 'request_failed', message: err.message }));
    res.status(500).json({ error: 'Internal error' });
  });
  return app;
}
```

```js
// server.js
import pg from 'pg';
import { makeApp } from './app.js';
if (!process.env.DATABASE_URL) throw Error('DATABASE_URL required');
const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid PORT');
const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5, connectionTimeoutMillis: 2000, statement_timeout: 3000
});
pool.on('error', err => console.error('Idle database client error', err.message));
const server = makeApp(pool).listen(port, '0.0.0.0');
let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  const deadline = setTimeout(() => {
    server.closeAllConnections();
    process.exit(1);
  }, 10000);
  deadline.unref();
  server.close(async err => {
    try { await pool.end(); }
    catch { process.exitCode = 1; }
    finally {
      clearTimeout(deadline);
      if (err) process.exitCode = 1;
    }
  });
}
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
```

```js
// app.test.js — integration-style HTTP test with injected data dependency
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { makeApp } from './app.js';
test('health, readiness and collection', async t => {
  const pool = { query: async () => ({ rows: [{ id: 1, name: 'Pen', price_cents: 150 }] }) };
  const server = makeApp(pool).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = 'http://127.0.0.1:' + server.address().port;
  assert.equal((await fetch(url+'/livez')).status, 200);
  assert.equal((await fetch(url+'/readyz')).status, 200);
  assert.equal((await (await fetch(url+'/api/products')).json()).items[0].name,'Pen');
  assert.equal((await fetch(url+'/missing')).status,404);
});
```

The fake pool tests HTTP behavior without a database; add separate real-database integration tests before release. Readiness checks a required table, not merely process existence. Liveness should not restart healthy app processes because a database is temporarily unavailable.

### 3. Build a Docker image

```dockerfile
# Dockerfile
# Use a supported Node LTS release; pin an approved digest in real CI.
FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --chown=node:node app.js server.js ./
USER node
EXPOSE 3000
CMD ["node","server.js"]
```

```text
# .dockerignore
node_modules
.git
.env
.env.*
coverage
*.log
```

Use a maintained image version and update it through a reviewed process. The image includes only runtime files. The foreground Node process receives termination signals directly. EXPOSE documents a port but does not publish it. Build with docker build -t inventory-api:local . and inspect docker image ls. For registry publication, tag an image with the commit SHA and push to your own authorized repository. Prefer a scoped token or OIDC where supported and deploy by digest, not by mutable latest.

### 4. Compose, persistence and database initialization

Create a separate init.sql in the lab:

```sql
CREATE TABLE products (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  name text NOT NULL UNIQUE,
  price_cents integer NOT NULL CHECK(price_cents>=0)
);
INSERT INTO products(name,price_cents) VALUES ('Pen',150),('Notebook',500);
```

```yaml
# compose.yaml — local lab only
services:
  db:
    image: postgres:16
    environment:
      POSTGRES_USER: course
      POSTGRES_PASSWORD: local-only-password
      POSTGRES_DB: inventory
    volumes:
      - db-data:/var/lib/postgresql/data
      - ./init.sql:/docker-entrypoint-initdb.d/01-init.sql:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U course -d inventory"]
      interval: 5s
      timeout: 3s
      retries: 12
  api:
    build: .
    environment:
      DATABASE_URL: postgres://course:local-only-password@db:5432/inventory
      PORT: "3000"
    depends_on:
      db:
        condition: service_healthy
    ports:
      - "127.0.0.1:3000:3000"
    stop_grace_period: 15s
    healthcheck:
      test: ["CMD", "node", "-e", "fetch('http://127.0.0.1:3000/readyz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
      interval: 10s
      timeout: 5s
      retries: 3
volumes:
  db-data:
```

```bash
docker compose up --build -d
docker compose ps
docker compose logs api
curl -fsS http://localhost:3000/livez
curl -fsS http://localhost:3000/readyz
curl -fsS http://localhost:3000/api/products
docker compose exec db psql -U course -d inventory -c 'SELECT * FROM products;'
docker compose down
# Recreate: named volume retains rows.
docker compose up -d
```

The lab password is intentionally public and local-only; use real secret management, a least-privileged app role, TLS and restricted network access in production. Initialization scripts run only when the database data directory is empty; use explicit migrations for future schema changes. docker compose down -v deletes named volumes, so never run it against data you want to keep. A bind mount makes source edits visible to a development container, but should not replace reproducible production images.

### 5. Deployment, DNS, health and smoke testing

A managed host typically offers build/start commands or Docker deployment, environment settings, domains, logs and health checks. For a native Node deploy use npm ci then npm start; for a container deploy use the built image and the platform's expected PORT. Put PostgreSQL on durable managed storage with a tested backup/restore process. Configure the host's DNS records and TLS using its documented workflow. Keep staging and production credentials/data isolated.

Do not assume a passing build means the service can handle real requests. A smoke test validates the deployed artifact and a small set of critical endpoints. Use bounded timeouts and fail on errors.

```bash
#!/usr/bin/env bash
set -euo pipefail
base="${1:?Provide base URL}"
curl -fsS --connect-timeout 3 --max-time 10 "$base/livez"
curl -fsS --connect-timeout 3 --max-time 10 "$base/readyz"
curl -fsS --connect-timeout 3 --max-time 10 "$base/api/products"
```

For graceful termination: stop accepting new connections, allow current requests to drain within the platform deadline, release connection pools and flush essential telemetry. A real service also coordinates load-balancer readiness and long-lived streams. Verify by sending SIGTERM during a local request. Never rely on SIGKILL to perform cleanup.

### 6. Continuous integration with GitHub Actions

Formatting and linting address different concerns. Prettier produces consistent layout. ESLint flags problematic patterns. Tests check behavior, type checking checks compile-time contracts, and CI combines them. Install Prettier and ESLint in your practice repo, configure rules for your source, and commit the lockfile. For example:

```bash
npm install -D prettier eslint @eslint/js globals
npm pkg set 'scripts.format:check=prettier --check .'
npm pkg set 'scripts.format=prettier --write .'
npm pkg set 'scripts.lint=eslint .'
```

```js
// eslint.config.js
import js from '@eslint/js';
import globals from 'globals';
export default [
  { ignores: ['node_modules/**','coverage/**','dist/**'] },
  js.configs.recommended,
  { files: ['**/*.js'], languageOptions: { globals: globals.node } }
];
```

```json
{ "singleQuote": true, "semi": true, "trailingComma": "none", "printWidth": 100 }
```

Save the JSON as .prettierrc.json and exclude generated files via .prettierignore. Run npm run format once, then run checks. Adjust lint errors rather than suppressing them blindly.

```yaml
# .github/workflows/ci.yml
name: CI
on:
  pull_request:
  push:
    branches: [main]
permissions:
  contents: read
jobs:
  validate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
          cache: npm
      - run: npm ci
      - run: npm run format:check
      - run: npm run lint
      - run: npm test
      - run: docker build -t inventory-api:ci .
```

Action tags and image tags above are illustrative; pin reviewed full action commit SHAs and image digests for hardened pipelines, and update them through dependency automation. Add npm run typecheck for TypeScript projects. Ensure required checks actually run for PRs; branch rules should require validation and reviews and restrict force pushes. Do not expose publishing credentials to untrusted PR code. Registry publish jobs should run only on trusted branch events after validation, use least-privileged credentials, and record the resulting digest.

### 7. Continuous delivery and backward-compatible migrations

Deploy the immutable image that CI validated. A common release sequence:

1. Build and scan an artifact; publish with commit metadata.
2. Deploy that digest to staging with environment-specific secrets.
3. Execute migrations in a serialized, controlled job.
4. Run smoke and integration tests, then approve/promote the same digest.
5. Perform a rolling/canary release and verify service-level signals.
6. Stop, roll back or roll forward based on compatibility and incident evidence.

Do not run arbitrary schema migrations from every app instance at boot. Use a migration runner with an advisory lock or equivalent coordination, record applied versions and set timeouts. Test migrations against realistic data sizes and restore procedures.

**Worked migration: replace a legacy product name field.** Assume products.name is the current field and title is the target field. Old readers must continue to work until every deployment uses title. Use separate deployments, not a single destructive SQL script.

```sql
-- 1. Expand
ALTER TABLE products ADD COLUMN title text;
-- 2. Backfill in bounded batches (repeat until 0 rows affected)
WITH batch AS (
  SELECT id FROM products WHERE title IS NULL ORDER BY id LIMIT 500
)
UPDATE products p SET title=p.name
FROM batch WHERE p.id=batch.id AND p.title IS NULL;
-- 3. Verify before switching reads
SELECT COUNT(*) FROM products WHERE title IS NULL OR title IS DISTINCT FROM name;
```

During overlap, update all writers to maintain both fields atomically, or use an appropriate temporary database mechanism to capture writes from older code. Reconcile after all writers are compatible. Switch readers only after verification. Preserve the old field for rollback until old code is retired. Then enforce target constraints and remove the old field in a later contract migration:

```sql
-- 4/5. Contract: only after old consumers and rollback dependency are gone.
ALTER TABLE products ALTER COLUMN title SET NOT NULL;
-- Recreate dependent uniqueness/index constraints for title as needed.
ALTER TABLE products DROP COLUMN name;
```

The final DROP is intentionally irreversible without restoring or reconstructing data; do not execute it during early rollout. Plan locking and indexes for production-sized tables. Feature flags decouple deployment from release; design a default, owner, kill switch and removal date. Application rollback is safe only if the previous code remains compatible with the database and side effects.

### 8. Observability and capacity planning

Collect structured logs, metrics and distributed traces where appropriate. Monitor request rate, errors, duration, saturation, DB connection usage, queue depth and deployment version. Alert on sustained user-visible impact and actionable resource conditions.

Little's Law approximates in-flight work as arrival rate × average time in a stable system. Example: 200 requests/sec at 100 ms average response time implies about 20 requests in flight. A five-connection pool on four replicas permits up to 20 database connections; account for migrations and operational headroom. Size based on measured workloads and downstream limits, not simply CPU count. Set service objectives and validate with load tests in a controlled environment. Backups are only useful if restore is regularly tested.

### 9. Content delivery networks and edge caching

A CDN serves cached content near clients. On a hit, the edge responds without going to the origin; on a miss, it fetches the origin response and may cache it according to policy. CDN costs depend on traffic, cache-hit ratio, requests, egress and compute. Some providers add DDoS protection and edge functions; ensure attackers cannot bypass the edge to reach an unprotected origin.

```http
Cache-Control: public, max-age=31536000, immutable
```

Use this for content-addressed static assets whose URLs change when content changes. For personalized data:

```http
Cache-Control: private, no-store
```

Cache keys must account for the representation dimensions that matter, such as query parameters and negotiated content. Avoid caching authenticated responses in shared caches by default. Validate invalidation, stale-serving policies and behavior when origin fails. Inspect headers with curl -I; provider-specific cache status headers vary.

**Mastery check and answers:** Why deploy by digest? It identifies the artifact actually tested. Why readiness rather than liveness for a temporary database outage? The process can recover without a restart; remove it from traffic if necessary. Why separate expand and contract migrations? Old and new versions overlap during rollout. Why not roll back a destructive migration automatically? Data may be lost or old code may no longer work. Why not cache personalized cart responses at the edge? The shared cache can disclose data across users.

References: [Docker documentation](https://docs.docker.com/), [GitHub Actions](https://docs.github.com/en/actions), [PostgreSQL](https://www.postgresql.org/docs/), [MDN HTTP caching](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Caching).


## Numbered lesson guide

### Lesson 419

**Intro to DevOps**

**Explanation.** DevOps combines engineering practices and automation for reliable delivery and operations. Treat deployment and observability as part of development.

**Example / practice.** Draw commit → build → test → artifact → deploy → observe → rollback.

**My notes:**

## Containers & Docker

### Lesson 420

**Intro**

**Explanation.** Containers package an application and its userspace dependencies, while sharing the host kernel. They differ from virtual machines, which run separate guest kernels.

**Example / practice.** Compare a process in a container with one in a VM.

**My notes:**

### Lesson 421

**What is Docker?**

**Explanation.** Docker builds images and runs isolated containers using namespaces, resource controls and filesystem layers. Containers are not a substitute for application security.

**Example / practice.** Run docker version and docker info; distinguish client, daemon, image and container.

**My notes:**

### Lesson 422

**Installing Docker**

**Explanation.** Install Docker from the official distribution for your OS; daemon access is highly privileged.

**Example / practice.** Verify docker version and run a trusted hello-world image in a local environment.

**My notes:**

### Lesson 423

**Docker Images**

**Explanation.** An image is a layered immutable filesystem and metadata; tags are mutable pointers, digests identify exact content.

**Example / practice.** Run docker image ls and docker image inspect; compare tag vs digest.

**My notes:**

### Lesson 424

**Node in a container**

**Explanation.** Run Node in a container using a trusted, supported base image. The container exits when its main process exits.

**Example / practice.** docker run --rm node:lts node --version; inspect the chosen image.

**My notes:**

### Lesson 425

**Containerizing an App Part 1**

**Explanation.** A Dockerfile defines reproducible image construction; order dependency manifest copies before application code for cache efficiency.

**Example / practice.** Start FROM node:lts-slim, WORKDIR /app, COPY package*.json ./, RUN npm ci.

**My notes:**

### Lesson 426

**Containerize an App part 2**

**Explanation.** Finish the image with application files and a foreground command; use .dockerignore, non-root user and a suitable production dependency set.

**Example / practice.** Build docker build -t demo-api . then run with -p 3000:3000; ensure the app binds 0.0.0.0.

**My notes:**

### Lesson 427

**Docker Hub**

**Explanation.** A registry stores images; Docker Hub is one registry. Push tagged artifacts, avoid embedding secrets and prefer immutable deployment references.

**Example / practice.** Tag a local test image and inspect its manifest; authenticate before pushing only to your own repository.

**My notes:**

### Lesson 428

**Development Workflows & Persistence**

**Explanation.** Container writable layers are disposable. Persist state using volumes, bind mounts or an external database.

**Example / practice.** Create a file in a container, remove it and observe whether it persists.

**My notes:**

### Lesson 429

**Named Volume**

**Explanation.** Named volumes are managed by Docker and persist beyond individual container lifetimes. Backups and access permissions remain necessary.

**Example / practice.** docker volume create demo-data; mount it with -v demo-data:/data; recreate the container.

**My notes:**

### Lesson 430

**Bind Mount**

**Explanation.** Bind mounts expose a host path inside a container, useful for development but coupled to host filesystem layout and permissions.

**Example / practice.** Mount a disposable project directory read-only and compare host/container contents.

**My notes:**

### Lesson 431

**Docker Compose Set Up**

**Explanation.** Compose declares multi-container services, networks, volumes and configuration in YAML. Dependency startup order does not guarantee readiness.

**Example / practice.** Write a compose.yaml for an API and database with a healthcheck.

**My notes:**

### Lesson 432

**Docker Compose Implementation**

**Explanation.** Run services with docker compose up; inspect logs, stop cleanly and avoid deleting volumes unintentionally.

**Example / practice.** docker compose ps; docker compose logs api; docker compose down; explain the effect of down -v.

**My notes:**

### Lesson 433

**Docker Outro**

**Explanation.** Review image vs container, build caching, registries, volumes and Compose.

**Example / practice.** Rebuild the app, recreate it and verify data persists only in intended storage.

**My notes:**

## Deployment

### Lesson 434

**Intro**

**Explanation.** Deployment moves a tested artifact into a running environment. Define configuration, readiness, secrets, persistence and rollback before exposing traffic.

**Example / practice.** List staging and production differences for a demo API.

**My notes:**

### Lesson 435

**Code check**

**Explanation.** Check build reproducibility, start command, dependency lock, health endpoint and secret handling before deploying.

**Example / practice.** Run npm ci, tests and the production start command locally.

**My notes:**

### Lesson 436

**The Node Environment**

**Explanation.** NODE_ENV is an application convention; runtime behavior depends on libraries. Validate required env vars and never assume production is automatically secure.

**Example / practice.** Compare development and production configuration with no secrets committed.

**My notes:**

### Lesson 437

**Push to GitHub**

**Explanation.** Push reviewed code and lockfiles to GitHub; CI should build from a known commit.

**Example / practice.** Verify git status and remote branch before pushing a disposable deployment project.

**My notes:**

### Lesson 438

**Render Build Command**

**Explanation.** A managed host build command installs dependencies and produces deployable artifacts; start command launches the app.

**Example / practice.** Configure npm ci and npm run build if needed; verify expected output in build logs.

**My notes:**

### Lesson 439

**Deploy with Docker**

**Explanation.** Deploy an OCI image using a supported host configuration and explicit port/environment settings.

**Example / practice.** Compare native Node deployment with Docker deployment, including image pull and cold-start costs.

**My notes:**

### Lesson 440

**Smoke Test**

**Explanation.** Smoke tests check essential deployment behavior quickly; they complement unit/integration tests.

**Example / practice.** Request /health and a representative read endpoint with timeouts; fail on unexpected status.

**My notes:**

### Lesson 441

**Domain Names**

**Explanation.** DNS maps domains to hosting endpoints; TLS certificates authenticate names. Record types and propagation depend on the provider.

**Example / practice.** Compare A/AAAA/CNAME records and verify HTTPS certificate hostname.

**My notes:**

### Lesson 442

**Database Problems**

**Explanation.** Local database files may disappear on ephemeral disks or diverge across replicas. Use managed durable storage and migration/backup procedures.

**Example / practice.** Restart a test deployment and verify records persist; compare local SQLite and PostgreSQL.

**My notes:**

### Lesson 443

**Staging**

**Explanation.** Staging mirrors critical production behavior without sharing production secrets or customer data.

**Example / practice.** Create separate databases, credentials and deployment configuration.

**My notes:**

### Lesson 444

**Merging**

**Explanation.** Merge reviewed changes only after checks pass; integrate deployment with branch policy and artifact provenance.

**Example / practice.** Inspect a test PR's diff and status checks before merge.

**My notes:**

### Lesson 445

**Alerts and Notifications**

**Explanation.** Alerts should be actionable and tied to service impact, not every transient error.

**Example / practice.** Define alerts for sustained 5xx rate, latency and failed health checks; include owner/runbook.

**My notes:**

### Lesson 446

**health endpoint**

**Explanation.** A liveness endpoint indicates process health; readiness indicates ability to serve. Deep dependency checks can cause cascading restarts if used incorrectly.

**Example / practice.** Design /livez and /readyz with bounded dependency checks.

**My notes:**

### Lesson 447

**Terminating Processes & Signals**

**Explanation.** SIGTERM requests graceful termination; stop accepting new work, drain requests and close resources before the platform deadline.

**Example / practice.** In a local Node server, handle SIGTERM and call server.close(); test with an in-flight request.

**My notes:**

### Lesson 448

**Outro**

**Explanation.** Review deployment, config, persistence, health, monitoring and shutdown.

**Example / practice.** Write a deploy checklist and rollback procedure for the practice app.

**My notes:**

## Continuous Integration

### Lesson 449

**CI/CD**

**Explanation.** CI integrates changes frequently and runs automated validation; CD keeps releases deployable or deploys them automatically, depending on policy.

**Example / practice.** Trace a PR through checks and distinguish delivery from deployment.

**My notes:**

### Lesson 450

**Project Setup**

**Explanation.** Prepare an isolated repo with a lockfile, deterministic tests and scripts.

**Example / practice.** Ensure npm ci and npm test work from a clean checkout.

**My notes:**

### Lesson 451

**GitHub Actions: Create Your First YAML File**

**Explanation.** GitHub Actions workflows are YAML files in .github/workflows with events, jobs, runners and steps.

**Example / practice.** Create a workflow triggered by pull_request that checks out code and runs tests.

**My notes:**

### Lesson 452

**GitHub Actions: Success**

**Explanation.** A green job means configured commands exited successfully, not that software is bug-free.

**Example / practice.** Inspect logs and confirm tests actually executed.

**My notes:**

### Lesson 453

**GitHub Actions: Failure**

**Explanation.** A failed step should produce diagnostic output and block protected merges when required.

**Example / practice.** Introduce an intentional failing test on a sandbox branch and inspect the job.

**My notes:**

### Lesson 454

**Formatting**

**Explanation.** Formatting standardizes code layout; it differs from semantic linting and type checking.

**Example / practice.** Compare a formatting-only diff with a behavior-changing diff.

**My notes:**

### Lesson 455

**Setting Up Prettier**

**Explanation.** Prettier formats source consistently across editors and CI. Pin its version in devDependencies.

**Example / practice.** npm install -D prettier; add scripts for prettier --write . and prettier --check .

**My notes:**

### Lesson 456

**Prettier Config**

**Explanation.** Prettier configuration records team choices such as printWidth and trailing commas. Avoid editor-specific drift.

**Example / practice.** Add a config and format a sample file twice to verify idempotence.

**My notes:**

### Lesson 457

**Prettier Ignore**

**Explanation.** .prettierignore excludes generated/vendor files; exclusions should be intentional and not hide maintained code.

**Example / practice.** Ignore dist and coverage; inspect which files prettier --check evaluates.

**My notes:**

### Lesson 458

**Adding Prettier to the YAML file**

**Explanation.** CI formatting should verify rather than mutate the checked-out code.

**Example / practice.** Add npm run format:check to the workflow and verify a formatting violation fails.

**My notes:**

### Lesson 459

**Linting**

**Explanation.** Linting detects problematic patterns and potential defects; it complements formatter, compiler and tests.

**Example / practice.** Compare unused variables and syntax formatting as different concerns.

**My notes:**

### Lesson 460

**ESLint Config**

**Explanation.** ESLint configuration defines parser, file scopes and rules; modern versions use flat config by default.

**Example / practice.** Use the installed version's setup guidance and inspect effective config.

**My notes:**

### Lesson 461

**Using ESLint**

**Explanation.** Run lint locally and in CI; auto-fix only supported rules and review resulting changes.

**Example / practice.** npm run lint; try a safe --fix on a disposable branch.

**My notes:**

### Lesson 462

**Configuring ESLint Rules**

**Explanation.** Rules can be off, warn or error and may accept options. Avoid disabling important checks globally to hide a local issue.

**Example / practice.** Configure no-unused-vars and test a deliberate violation.

**My notes:**

### Lesson 463

**Adding ESLint to YAML file**

**Explanation.** Add lint to the CI workflow with clear failure behavior; keep dependencies reproducible.

**Example / practice.** Run npm ci followed by npm run lint and inspect failure output.

**My notes:**

### Lesson 464

**Setting Up Docker**

**Explanation.** A CI container build validates the Dockerfile and creates the deployable artifact. Use trusted bases and cache dependencies safely.

**Example / practice.** Build the same Dockerfile locally and in CI; inspect image size and layers.

**My notes:**

### Lesson 465

**Private Repository on Docker Hub**

**Explanation.** Private registries restrict artifact access. Use scoped credentials and do not rely on image tags for integrity.

**Example / practice.** Create a private sandbox repository and document pull permissions.

**My notes:**

### Lesson 466

**Adding Docker to YAML file**

**Explanation.** Build/push jobs should run only after validation and on intended trusted events. Prefer minimal permissions and pinned action versions/SHAs.

**Example / practice.** Design separate test and publish jobs with needs and a branch condition.

**My notes:**

### Lesson 467

**Docker Auth with GitHub Variables & Secrets**

**Explanation.** GitHub Actions secrets store sensitive credentials; variables store non-sensitive settings. Avoid printing secrets or exposing them to untrusted PR code.

**Example / practice.** Use a scoped registry token and verify least-privilege workflow permissions.

**My notes:**

### Lesson 468

**Testing Our New Docker Hub Job**

**Explanation.** Validate image publication by pulling the exact expected digest and running a smoke test.

**Example / practice.** Compare build output digest with registry manifest; never deploy a mutable latest tag alone.

**My notes:**

### Lesson 469

**PR Status Checks**

**Explanation.** Required status checks prevent merging when named checks fail or are missing. Ensure trigger filters do not leave required checks permanently pending.

**Example / practice.** Open a test PR and confirm checks report their intended status.

**My notes:**

### Lesson 470

**Branch Rulesets (Branch Protection)**

**Explanation.** Rulesets protect branches by requiring review, checks and restrictions on force pushes. Scope bypass permissions carefully.

**Example / practice.** Configure protections for a sandbox default branch and verify a failing PR cannot merge.

**My notes:**

### Lesson 471

**CI Outro**

**Explanation.** Review reproducible dependencies, formatting, linting, tests, image build and branch protection.

**Example / practice.** Sketch a minimal CI DAG and identify what blocks artifact publication.

**My notes:**

## Continuous Delivery

### Lesson 472

**Intro**

**Explanation.** Continuous delivery automates release preparation, promotion and verification. Deploy the artifact tested by CI rather than rebuilding differently in production.

**Example / practice.** Design staging → approval → production promotion using image digests.

**My notes:**

### Lesson 473

**Upgrade Our App**

**Explanation.** Prepare application changes with tests, explicit schema compatibility and operational signals.

**Example / practice.** Add a feature and list required migration, health and rollback checks.

**My notes:**

### Lesson 474

**Prepare Your Local Repo**

**Explanation.** Sync the local repository with the intended branch and verify clean builds before changing deployment automation.

**Example / practice.** git fetch origin; git status; run npm ci and tests.

**My notes:**

### Lesson 475

**Create Neon Database and Run Migrations**

**Explanation.** Managed PostgreSQL requires scoped credentials, TLS and reproducible migrations. Separate staging and production databases.

**Example / practice.** Create a test database, run migrations once and verify the schema version.

**My notes:**

### Lesson 476

**Deploying on Render**

**Explanation.** Configure managed hosting with required environment variables, start command and a health endpoint.

**Example / practice.** Deploy to a test environment and verify logs and HTTPS.

**My notes:**

### Lesson 477

**Automate The Deployment**

**Explanation.** Automate deployment only after successful checks and artifact publication. Use narrowly scoped credentials and protect production environments.

**Example / practice.** Trigger a sandbox deployment after CI; verify the deployed commit/digest.

**My notes:**

### Lesson 478

**Automate Migrations**

**Explanation.** Automate migrations as a controlled one-off step with locking, timeouts and failure visibility; avoid every replica racing to migrate.

**Example / practice.** Simulate two deploy attempts and verify migrations serialize or safely fail.

**My notes:**

### Lesson 479

**Backward-compatible Migrations**

**Explanation.** Backward-compatible migrations allow old and new application versions to coexist during rolling deployment. Avoid destructive changes in the first release.

**Example / practice.** Plan changing a field from old_name to new_name with overlapping support.

**My notes:**

### Lesson 480

**Migrations - Expand**

**Explanation.** Expand schema by adding new nullable columns/tables/indexes before relying on them. Account for DDL locks and database-specific online operations.

**Example / practice.** Add a nullable column in staging and verify old code still works.

**My notes:**

### Lesson 481

**Migrations - Backfill**

**Explanation.** Backfill existing rows in resumable, bounded batches; monitor load and validate completion.

**Example / practice.** Design an idempotent batch update with a checkpoint and null predicate.

**My notes:**

### Lesson 482

**Migrations - Prepare**

**Explanation.** Prepare application code to handle both schemas; if dual writing, define consistency and failure handling.

**Example / practice.** Test old and new versions reading/writing during migration.

**My notes:**

### Lesson 483

**Migrations - Switch**

**Explanation.** Switch reads to the new schema after backfill and verification; use a controlled flag or deployment.

**Example / practice.** Verify data equality, switch a subset of traffic and monitor errors.

**My notes:**

### Lesson 484

**Migrations - Contract**

**Explanation.** Contract removes obsolete schema only after no old consumers remain and rollback requirements are satisfied.

**Example / practice.** Confirm usage telemetry and backup before dropping a legacy column.

**My notes:**

### Lesson 485

**Health Checks**

**Explanation.** Health checks gate traffic and deployment success. Set appropriate thresholds, timeouts and startup grace periods.

**Example / practice.** Test an unhealthy replica and verify routing stops without unnecessary cascading restart.

**My notes:**

### Lesson 486

**Feature Flags**

**Explanation.** Feature flags separate release from deployment and allow gradual rollout or emergency disablement. Flags require lifecycle and ownership.

**Example / practice.** Roll out to a test cohort, verify metrics and remove stale flags later.

**My notes:**

### Lesson 487

**Rollbacks**

**Explanation.** Rollback restores application behavior, but database changes and external side effects may be irreversible. Plan roll-forward and compatible rollback.

**Example / practice.** Re-deploy the previous digest in staging; verify it works with the expanded schema.

**My notes:**

### Lesson 488

**Professional CI Pipeline**

**Explanation.** Professional CI includes reproducible dependencies, lint/type checks, tests, artifact scanning/build and provenance with least privilege.

**Example / practice.** Design a parallel-check pipeline whose artifact job runs only after required checks.

**My notes:**

### Lesson 489

**Professional CD Pipeline**

**Explanation.** Professional CD promotes immutable artifacts, runs controlled migrations, checks health, observes rollout and stops/rolls back on failure.

**Example / practice.** Draw deployment gates and define success/failure metrics.

**My notes:**

### Lesson 490

**Deploying to PRODUCTION**

**Explanation.** Production deployment needs operational ownership, safe rollout, monitoring and a recovery path. Avoid using production as a test environment.

**Example / practice.** Write a release runbook with prechecks, rollout, smoke tests and rollback triggers.

**My notes:**

### Lesson 491

**Outro**

**Explanation.** Review CI/CD, migrations, health checks, feature flags and rollback.

**Example / practice.** Explain why a successful build does not guarantee a safe release.

**My notes:**

## Content Delivery Networks

### Lesson 492

**Problems with Origin Servers**

**Explanation.** Origin servers bear all direct request load without an intermediary cache; latency and geography affect users.

**Example / practice.** Compare distant clients requesting the same static asset from one origin.

**My notes:**

### Lesson 493

**Solution: CDNs**

**Explanation.** CDNs cache and serve eligible content at distributed edge locations, reducing origin load and latency. Dynamic requests may still reach origin.

**Example / practice.** Draw user → edge → origin and trace cache hit/miss.

**My notes:**

### Lesson 494

**DDoS Protection**

**Explanation.** CDNs can absorb/filter some DDoS traffic, but protection depends on configuration and origin exposure.

**Example / practice.** Restrict direct origin access where appropriate and define upstream protection.

**My notes:**

### Lesson 495

**Caching**

**Explanation.** Cache-Control, TTLs, validators and cache keys control reuse. Never cache personalized content publicly without correct isolation.

**Example / practice.** Compare public,max-age with private,no-store; inspect Age and cache-status headers.

**My notes:**

### Lesson 496

**Reliability**

**Explanation.** Edge redundancy can improve availability and stale-serving behavior, but creates dependencies and invalidation challenges.

**Example / practice.** Design origin-failure behavior for static assets and non-cacheable APIs.

**My notes:**

### Lesson 497

**Cost**

**Explanation.** CDN costs include requests, data transfer, storage and edge compute; savings depend on cache-hit rate and origin egress.

**Example / practice.** Estimate cost for a fixture with 90% cache-hit ratio and compare direct serving.

**My notes:**

### Lesson 498

**Edge Functions**

**Explanation.** Edge functions execute lightweight logic near clients; runtime, CPU, network and state limits differ from origin services.

**Example / practice.** Implement a simple redirect or header rewrite; keep authoritative writes at an appropriate data layer.

**My notes:**

### Lesson 499

**CDN Drawbacks & Gotchas**

**Explanation.** CDN pitfalls include stale content, cache poisoning, wrong cache keys, sensitive data caching and debugging complexity.

**Example / practice.** Test variants by authorization, locale and query; ensure private responses are not shared.

**My notes:**

### Lesson 500

**Try Out a CDN!**

**Explanation.** Try caching a harmless static asset on a test CDN, configure TTL and verify behavior.

**Example / practice.** Use curl -I to inspect headers before/after repeated requests and invalidation.

**My notes:**

