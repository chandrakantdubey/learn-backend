# 11 — DevOps

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md) · [Module projects](../projects/11-devops.md) · [Runnable example](../labs/nodejs/README.md#lab-5--container-packaging)

82 lessons. Each lesson includes its explanation, worked example, result, deeper understanding, a practice problem with solution, and any associated project material. Use a disposable lab; **My notes** is for your own observations.

### Lesson 419

**Intro to DevOps**

**Explanation.** DevOps combines engineering practices and automation for reliable delivery and operations. Treat deployment and observability as part of development.

**Practice / apply.** Draw commit → build → test → artifact → deploy → observe → rollback.

#### Worked example

```text
Commit → CI checks → build immutable artifact → staging → approval/promotion → production → monitoring and feedback.
```

**Expected result / takeaway:** DevOps is a delivery and operational feedback loop; automation needs observable and recoverable outcomes.

#### 1. The delivery lifecycle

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

#### Deeper understanding

DevOps connects delivery and feedback; automation without observability can accelerate failures.

#### Practice problem and solution

**Problem:** What evidence should precede a release?

<details>
<summary>Show solution</summary>

Passing checks, artifact identity, migration compatibility, health metrics and rollback plan.

</details>

**My notes:**

## Containers & Docker

### Lesson 420

**Intro**

**Explanation.** Containers package an application and its userspace dependencies, while sharing the host kernel. They differ from virtual machines, which run separate guest kernels.

**Practice / apply.** Compare a process in a container with one in a VM.

#### Worked example

```text
Application process + runtime + dependencies packaged into image; container starts from image.
```

**Expected result / takeaway:** The application still shares the host kernel and needs a deliberate security boundary.

#### Deeper understanding

Containers isolate processes but share the host kernel.

#### Practice problem and solution

**Problem:** What differs from a VM?

<details>
<summary>Show solution</summary>

A VM has its own guest kernel; containers share host kernel with namespace/resource isolation.

</details>

**My notes:**

### Lesson 421

**What is Docker?**

**Explanation.** Docker builds images and runs isolated containers using namespaces, resource controls and filesystem layers. Containers are not a substitute for application security.

**Practice / apply.** Run docker version and docker info; distinguish client, daemon, image and container.

#### Worked example

```bash
docker run --rm hello-world
```

**Expected result / takeaway:** Docker downloads an image if needed and starts a disposable container. The container exits after printing its greeting.

#### Deeper understanding

Docker daemon access is powerful; container isolation isn't a complete security boundary.

#### Practice problem and solution

**Problem:** Why avoid mounting Docker socket into untrusted app?

<details>
<summary>Show solution</summary>

It can permit control of host containers and filesystem; restrict access.

</details>

**My notes:**

### Lesson 422

**Installing Docker**

**Explanation.** Install Docker from the official distribution for your OS; daemon access is highly privileged.

**Practice / apply.** Verify docker version and run a trusted hello-world image in a local environment.

#### Worked example

```bash
docker version; docker info; docker context show
```

**Expected result / takeaway:** Client/server information confirms access to the intended daemon. Docker socket access is highly privileged.

#### Deeper understanding

Check client, daemon and context before operating.

#### Practice problem and solution

**Problem:** How verify intended Docker daemon?

<details>
<summary>Show solution</summary>

docker context show; docker version; inspect context before destructive actions.

</details>

**My notes:**

### Lesson 423

**Docker Images**

**Explanation.** An image is a layered immutable filesystem and metadata; tags are mutable pointers, digests identify exact content.

**Practice / apply.** Run docker image ls and docker image inspect; compare tag vs digest.

#### Worked example

```bash
docker pull node:22-bookworm-slim; docker image inspect node:22-bookworm-slim --format '{{.Id}}'
```

**Expected result / takeaway:** Image ID identifies content locally; a tag can move. Use approved digest references for repeatable releases.

#### Deeper understanding

Tags are mutable, digests identify content.

#### Practice problem and solution

**Problem:** How ensure staging and production run same artifact?

<details>
<summary>Show solution</summary>

Deploy identical verified image digest.

</details>

**My notes:**

### Lesson 424

**Node in a container**

**Explanation.** Run Node in a container using a trusted, supported base image. The container exits when its main process exits.

**Practice / apply.** docker run --rm node:lts node --version; inspect the chosen image.

#### Worked example

```bash
docker run --rm node:22-bookworm-slim node -e "console.log(process.version)"
```

**Expected result / takeaway:** Prints the Node version inside the container, independent of the host Node installation.

#### Deeper understanding

Container runtime doesn't need host Node installation.

#### Practice problem and solution

**Problem:** Run a disposable Node version check.

<details>
<summary>Show solution</summary>

docker run --rm node:22-bookworm-slim node --version; choose supported approved version.

</details>

**My notes:**

### Lesson 425

**Containerizing an App Part 1**

**Explanation.** A Dockerfile defines reproducible image construction; order dependency manifest copies before application code for cache efficiency.

**Practice / apply.** Start FROM node:lts-slim, WORKDIR /app, COPY package*.json ./, RUN npm ci.

#### Worked example

```dockerfile
FROM node:22-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
```

**Expected result / takeaway:** Dependency installation is cached when lockfiles do not change; pin the base digest in hardened CI.

#### 2. Container foundations and local service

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

#### Deeper understanding

Layer caching benefits from copying dependency manifests before source.

#### Practice problem and solution

**Problem:** Why npm ci rather than npm install in Docker build?

<details>
<summary>Show solution</summary>

Installs locked graph and rejects inconsistent manifest/lockfile.

</details>

**My notes:**

### Lesson 426

**Containerize an App part 2**

**Explanation.** Finish the image with application files and a foreground command; use .dockerignore, non-root user and a suitable production dependency set.

**Practice / apply.** Build docker build -t demo-api . then run with -p 3000:3000; ensure the app binds 0.0.0.0.

#### Worked example

```dockerfile
COPY --chown=node:node app.js server.js ./
USER node
EXPOSE 3000
CMD ["node","server.js"]
```

**Expected result / takeaway:** Run as a non-root user with an exec-form foreground process that receives termination signals.

#### 3. Build a Docker image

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

#### Deeper understanding

Exec-form CMD allows process to receive termination signal directly.

#### Practice problem and solution

**Problem:** Why run as non-root?

<details>
<summary>Show solution</summary>

Reduce privileges and potential impact of application compromise.

</details>

**My notes:**

### Lesson 427

**Docker Hub**

**Explanation.** A registry stores images; Docker Hub is one registry. Push tagged artifacts, avoid embedding secrets and prefer immutable deployment references.

**Practice / apply.** Tag a local test image and inspect its manifest; authenticate before pushing only to your own repository.

#### Worked example

```bash
# Replace USERNAME with your own registry namespace.
docker tag inventory-api:local USERNAME/inventory-api:lab
docker push USERNAME/inventory-api:lab
```

**Expected result / takeaway:** Push requires an authenticated, authorized registry account; tag by commit for traceability and record digest.

#### Deeper understanding

Registry credentials should be scoped to required repository/actions.

#### Practice problem and solution

**Problem:** What tag assists traceability?

<details>
<summary>Show solution</summary>

Commit SHA; record immutable image digest for deployment.

</details>

**My notes:**

### Lesson 428

**Development Workflows & Persistence**

**Explanation.** Container writable layers are disposable. Persist state using volumes, bind mounts or an external database.

**Practice / apply.** Create a file in a container, remove it and observe whether it persists.

#### Worked example

```text
Image: immutable filesystem layers. Container writable layer: temporary changes. Volume: survives container deletion. Bind mount: host directory.
```

**Expected result / takeaway:** Store durable database data in a managed database or explicitly backed-up volume, not an ephemeral container layer.

#### Deeper understanding

Container writable layers are disposable.

#### Practice problem and solution

**Problem:** Where store DB records?

<details>
<summary>Show solution</summary>

Managed durable database or explicitly backed-up named volume; not writable image layer.

</details>

**My notes:**

### Lesson 429

**Named Volume**

**Explanation.** Named volumes are managed by Docker and persist beyond individual container lifetimes. Backups and access permissions remain necessary.

**Practice / apply.** docker volume create demo-data; mount it with -v demo-data:/data; recreate the container.

#### Worked example

```bash
docker volume create backend-course-demo
docker run --rm -v backend-course-demo:/data alpine sh -c 'echo hello >/data/note'
docker run --rm -v backend-course-demo:/data alpine cat /data/note
```

**Expected result / takeaway:** Prints hello from a new container, proving the named volume persists.

#### Deeper understanding

Named volumes outlive containers but are not backups.

#### Practice problem and solution

**Problem:** What does docker compose down -v do?

<details>
<summary>Show solution</summary>

Removes declared named volumes; may erase DB data.

</details>

**My notes:**

### Lesson 430

**Bind Mount**

**Explanation.** Bind mounts expose a host path inside a container, useful for development but coupled to host filesystem layout and permissions.

**Practice / apply.** Mount a disposable project directory read-only and compare host/container contents.

#### Worked example

```bash
mkdir -p bind-demo; printf 'hello\n' > bind-demo/note
docker run --rm --mount type=bind,source="$(pwd)/bind-demo",target=/data,readonly alpine cat /data/note
```

**Expected result / takeaway:** Container sees the host file; read-only prevents modification from the container.

#### Deeper understanding

Bind mounts couple runtime to host path and permissions.

#### Practice problem and solution

**Problem:** When prefer read-only mount?

<details>
<summary>Show solution</summary>

When container only needs to read host fixture/config.

</details>

**My notes:**

### Lesson 431

**Docker Compose Set Up**

**Explanation.** Compose declares multi-container services, networks, volumes and configuration in YAML. Dependency startup order does not guarantee readiness.

**Practice / apply.** Write a compose.yaml for an API and database with a healthcheck.

#### Worked example

```yaml
services:
  api:
    build: .
    ports:
      - "127.0.0.1:3000:3000"
```

**Expected result / takeaway:** Compose declares services and port bindings; binding host loopback limits local lab exposure.

#### Deeper understanding

Compose service DNS uses service names; depends_on alone isn't readiness.

#### Practice problem and solution

**Problem:** Which hostname should API use to access db?

<details>
<summary>Show solution</summary>

db on Compose network, not localhost.

</details>

**My notes:**

### Lesson 432

**Docker Compose Implementation**

**Explanation.** Run services with docker compose up; inspect logs, stop cleanly and avoid deleting volumes unintentionally.

**Practice / apply.** docker compose ps; docker compose logs api; docker compose down; explain the effect of down -v.

#### Worked example

```bash
docker compose up --build -d; docker compose ps; docker compose logs api
```

**Expected result / takeaway:** Services start with declared dependencies; verify readiness before sending requests. See complete database/API stack below.

#### 4. Compose, persistence and database initialization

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

#### Deeper understanding

Health checks should validate actual ability to serve.

#### Practice problem and solution

**Problem:** What should API do if DB startup fails?

<details>
<summary>Show solution</summary>

Remain unready/fail clearly; use bounded retry and inspect logs.

</details>

**My notes:**

### Lesson 433

**Docker Outro**

**Explanation.** Review image vs container, build caching, registries, volumes and Compose.

**Practice / apply.** Rebuild the app, recreate it and verify data persists only in intended storage.

#### Worked example

```bash
docker compose down; docker compose up -d; docker compose ps
```

**Expected result / takeaway:** Named volumes persist across down/up. Avoid down -v unless the data is intentionally disposable.

#### Deeper understanding

Recreating containers tests storage assumptions.

#### Practice problem and solution

**Problem:** How verify persistence safely?

<details>
<summary>Show solution</summary>

Insert disposable row, recreate without deleting volume, query row again.

</details>

**My notes:**

## Deployment

### Lesson 434

**Intro**

**Explanation.** Deployment moves a tested artifact into a running environment. Define configuration, readiness, secrets, persistence and rollback before exposing traffic.

**Practice / apply.** List staging and production differences for a demo API.

#### Worked example

```text
Deploy contract: selected artifact, required environment, port, health endpoints, secrets, persistent storage, rollback plan.
```

**Expected result / takeaway:** Treat deployment as reproducible configuration, not manual server editing.

#### Deeper understanding

A deployment is an artifact plus environment-specific config.

#### Practice problem and solution

**Problem:** Which details should not be embedded in image?

<details>
<summary>Show solution</summary>

Secrets, environment-specific credentials and mutable data.

</details>

**My notes:**

### Lesson 435

**Code check**

**Explanation.** Check build reproducibility, start command, dependency lock, health endpoint and secret handling before deploying.

**Practice / apply.** Run npm ci, tests and the production start command locally.

#### Worked example

```bash
npm ci; npm test; npm run lint; npm run format:check
```

**Expected result / takeaway:** A clean locked installation and passing checks form predeployment evidence; remove checks not defined by the project only deliberately.

#### Deeper understanding

Clean checkout detects implicit local dependencies.

#### Practice problem and solution

**Problem:** What run before deploy?

<details>
<summary>Show solution</summary>

npm ci, type/lint/test checks as configured, container build and smoke.

</details>

**My notes:**

### Lesson 436

**The Node Environment**

**Explanation.** NODE_ENV is an application convention; runtime behavior depends on libraries. Validate required env vars and never assume production is automatically secure.

**Practice / apply.** Compare development and production configuration with no secrets committed.

#### Worked example

```bash
NODE_ENV=production node -e "console.log(process.env.NODE_ENV)"
```

**Expected result / takeaway:** Prints production. Environment variables are strings; validate config at startup.

#### Deeper understanding

NODE_ENV changes conventions in some libraries, not all security settings.

#### Practice problem and solution

**Problem:** Is NODE_ENV=production sufficient hardening?

<details>
<summary>Show solution</summary>

No; configure TLS, auth, secrets, limits and observability explicitly.

</details>

**My notes:**

### Lesson 437

**Push to GitHub**

**Explanation.** Push reviewed code and lockfiles to GitHub; CI should build from a known commit.

**Practice / apply.** Verify git status and remote branch before pushing a disposable deployment project.

#### Worked example

```bash
git status --short; git add package.json package-lock.json app.js server.js; git commit -m 'Prepare deployable API'; git push
```

**Expected result / takeaway:** Pushes reviewed source and lockfile from your practice branch; do not add .env or credentials.

#### Deeper understanding

Git push publishes commits, not uncommitted local files.

#### Practice problem and solution

**Problem:** How confirm intended deployment source?

<details>
<summary>Show solution</summary>

git status, git log -1, verify remote SHA and pipeline artifact.

</details>

**My notes:**

### Lesson 438

**Render Build Command**

**Explanation.** A managed host build command installs dependencies and produces deployable artifacts; start command launches the app.

**Practice / apply.** Configure npm ci and npm run build if needed; verify expected output in build logs.

#### Worked example

```text
Managed Node service: Build command npm ci; Start command npm start; environment PORT supplied by host; readiness /readyz.
```

**Expected result / takeaway:** The service must bind 0.0.0.0 and honor the injected port; check provider documentation for current UI.

#### Deeper understanding

Hosted build/start commands are distinct and must match artifact.

#### Practice problem and solution

**Problem:** Where define runtime start?

<details>
<summary>Show solution</summary>

package.json scripts.start or container CMD; honor platform PORT.

</details>

**My notes:**

### Lesson 439

**Deploy with Docker**

**Explanation.** Deploy an OCI image using a supported host configuration and explicit port/environment settings.

**Practice / apply.** Compare native Node deployment with Docker deployment, including image pull and cold-start costs.

#### Worked example

```bash
docker build -t inventory-api:local .
docker image inspect inventory-api:local --format '{{json .Config.Cmd}}'
```

**Expected result / takeaway:** Shows the image entry command; deploy the CI-built digest and configure secrets outside image.

#### Deeper understanding

Image build success doesn't imply application readiness.

#### Practice problem and solution

**Problem:** How test container locally?

<details>
<summary>Show solution</summary>

Run it with required lab env and dependency network, request /readyz.

</details>

**My notes:**

### Lesson 440

**Smoke Test**

**Explanation.** Smoke tests check essential deployment behavior quickly; they complement unit/integration tests.

**Practice / apply.** Request /health and a representative read endpoint with timeouts; fail on unexpected status.

#### Worked example

```bash
curl -fsS --connect-timeout 3 --max-time 10 http://localhost:3000/livez
curl -fsS --max-time 10 http://localhost:3000/readyz
```

**Expected result / takeaway:** Both must return success before promotion; curl -f fails on HTTP errors.

#### Deeper understanding

Smoke checks need explicit timeouts and failure statuses.

#### Practice problem and solution

**Problem:** Make curl fail on 500.

<details>
<summary>Show solution</summary>

curl -fsS --max-time 10 URL; nonzero exit on error.

</details>

**My notes:**

### Lesson 441

**Domain Names**

**Explanation.** DNS maps domains to hosting endpoints; TLS certificates authenticate names. Record types and propagation depend on the provider.

**Practice / apply.** Compare A/AAAA/CNAME records and verify HTTPS certificate hostname.

#### Worked example

```text
api.example.test CNAME → provider-assigned hostname (illustrative only). Verify DNS answer, TLS hostname and HTTP route.
```

**Expected result / takeaway:** DNS maps a name to ingress; TLS certificate must cover the hostname. Provider-specific records vary.

#### Deeper understanding

DNS routing and TLS identity are separate.

#### Practice problem and solution

**Problem:** After configuring CNAME, what verify?

<details>
<summary>Show solution</summary>

DNS answer and HTTPS certificate hostname, then application health.

</details>

**My notes:**

### Lesson 442

**Database Problems**

**Explanation.** Local database files may disappear on ephemeral disks or diverge across replicas. Use managed durable storage and migration/backup procedures.

**Practice / apply.** Restart a test deployment and verify records persist; compare local SQLite and PostgreSQL.

#### Worked example

```text
Replica A writes to local SQLite file; replica B cannot see that file. Replace with shared durable DB or explicitly choose a single-node architecture.
```

**Expected result / takeaway:** Ephemeral files and independent writable layers are not a multi-replica database.

#### Deeper understanding

Multiple replicas cannot rely on independent local SQLite files for shared state.

#### Practice problem and solution

**Problem:** Why move to shared managed PostgreSQL?

<details>
<summary>Show solution</summary>

Durable common data and coordinated concurrency; pool and migration policies remain needed.

</details>

**My notes:**

### Lesson 443

**Staging**

**Explanation.** Staging mirrors critical production behavior without sharing production secrets or customer data.

**Practice / apply.** Create separate databases, credentials and deployment configuration.

#### Worked example

```text
Staging: separate DB, credentials, domain, quota. Production: separate access and deployment approvals. Same artifact digest in both.
```

**Expected result / takeaway:** Environment isolation protects real data while making tests representative.

#### Deeper understanding

Staging should mirror critical production behavior but isolate secrets and data.

#### Practice problem and solution

**Problem:** Can staging reuse production DB?

<details>
<summary>Show solution</summary>

Avoid; separate credentials/databases and use sanitized fixtures.

</details>

**My notes:**

### Lesson 444

**Merging**

**Explanation.** Merge reviewed changes only after checks pass; integrate deployment with branch policy and artifact provenance.

**Practice / apply.** Inspect a test PR's diff and status checks before merge.

#### Worked example

```bash
git fetch origin; git diff origin/main...HEAD; git log origin/main..HEAD --oneline
```

**Expected result / takeaway:** Review the proposed merge; protected main requires CI and review before deployment.

#### Deeper understanding

Review and CI should gate integration.

#### Practice problem and solution

**Problem:** Why use pull requests rather than direct unreviewed changes?

<details>
<summary>Show solution</summary>

Traceability, independent review and required checks.

</details>

**My notes:**

### Lesson 445

**Alerts and Notifications**

**Explanation.** Alerts should be actionable and tied to service impact, not every transient error.

**Practice / apply.** Define alerts for sustained 5xx rate, latency and failed health checks; include owner/runbook.

#### Worked example

```text
Alert: sustained 5xx increase + affected traffic + deployment version + dashboard/runbook link.
```

**Expected result / takeaway:** An actionable alert needs user impact, severity, ownership and next steps; do not alert on every log line.

#### 8. Observability and capacity planning

Collect structured logs, metrics and distributed traces where appropriate. Monitor request rate, errors, duration, saturation, DB connection usage, queue depth and deployment version. Alert on sustained user-visible impact and actionable resource conditions.

Little's Law approximates in-flight work as arrival rate × average time in a stable system. Example: 200 requests/sec at 100 ms average response time implies about 20 requests in flight. A five-connection pool on four replicas permits up to 20 database connections; account for migrations and operational headroom. Size based on measured workloads and downstream limits, not simply CPU count. Set service objectives and validate with load tests in a controlled environment. Backups are only useful if restore is regularly tested.

#### Deeper understanding

Alerts should be actionable and tied to impact.

#### Practice problem and solution

**Problem:** Which alert is preferable: single error or sustained 5xx burn?

<details>
<summary>Show solution</summary>

Sustained user-visible error budget burn with runbook and owner.

</details>

**My notes:**

### Lesson 446

**health endpoint**

**Explanation.** A liveness endpoint indicates process health; readiness indicates ability to serve. Deep dependency checks can cause cascading restarts if used incorrectly.

**Practice / apply.** Design /livez and /readyz with bounded dependency checks.

#### Worked example

```js
app.get('/livez',(_,res)=>res.json({ok:true}));app.get('/readyz',async(_,res)=>{try{await pool.query('SELECT 1');res.json({ok:true});}catch{res.status(503).json({ok:false});}});
```

**Expected result / takeaway:** Liveness verifies process health; readiness may depend on DB availability. Bound DB query time.

#### Deeper understanding

Liveness tests process; readiness tests ability to serve.

#### Practice problem and solution

**Problem:** DB outage: restart all healthy app processes?

<details>
<summary>Show solution</summary>

Usually no; mark unready when appropriate, recover without cascading restarts.

</details>

**My notes:**

### Lesson 447

**Terminating Processes & Signals**

**Explanation.** SIGTERM requests graceful termination; stop accepting new work, drain requests and close resources before the platform deadline.

**Practice / apply.** In a local Node server, handle SIGTERM and call server.close(); test with an in-flight request.

#### Worked example

```js
process.once('SIGTERM',()=>{server.close(async()=>{await pool.end();});setTimeout(()=>{server.closeAllConnections();process.exit(1);},10000).unref();});
```

**Expected result / takeaway:** Stop new connections, drain active requests and close pool; use a finite shutdown deadline.

#### Deeper understanding

SIGTERM should initiate bounded draining and resource cleanup.

#### Practice problem and solution

**Problem:** What if shutdown exceeds platform grace period?

<details>
<summary>Show solution</summary>

Process may be killed; set internal deadline shorter than platform grace.

</details>

**My notes:**

### Lesson 448

**Outro**

**Explanation.** Review deployment, config, persistence, health, monitoring and shutdown.

**Practice / apply.** Write a deploy checklist and rollback procedure for the practice app.

#### Worked example

```text
Deploy review: config validated, artifact selected, DB reachable, smoke test passes, logs/metrics visible, graceful termination and rollback checked.
```

**Expected result / takeaway:** A release is successful only when users can reliably access the intended behavior.

#### 5. Deployment, DNS, health and smoke testing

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

#### Deeper understanding

Deployment review should include recovery and data integrity.

#### Practice problem and solution

**Problem:** Name three postdeploy checks.

<details>
<summary>Show solution</summary>

Health, representative API response and error/latency metrics compared to baseline.

</details>

**My notes:**

## Continuous Integration

### Lesson 449

**CI/CD**

**Explanation.** CI integrates changes frequently and runs automated validation; CD keeps releases deployable or deploys them automatically, depending on policy.

**Practice / apply.** Trace a PR through checks and distinguish delivery from deployment.

#### Worked example

```text
CI verifies each change; continuous delivery keeps releases deployable; continuous deployment automatically promotes according to policy.
```

**Expected result / takeaway:** All three need repeatable tests and controlled artifact handling.

#### Deeper understanding

CI is frequent validation; continuous delivery is releasability; deployment is automatic release under policy.

#### Practice problem and solution

**Problem:** Can CI pass while CD fails?

<details>
<summary>Show solution</summary>

Yes; runtime config, migrations, health or dependencies can fail.

</details>

**My notes:**

### Lesson 450

**Project Setup**

**Explanation.** Prepare an isolated repo with a lockfile, deterministic tests and scripts.

**Practice / apply.** Ensure npm ci and npm test work from a clean checkout.

#### Worked example

```bash
npm init -y; npm pkg set type=module; npm pkg set 'scripts.test=node --test'
printf "import assert from 'node:assert/strict'; assert.equal(1+1,2);\n" > app.test.js; npm test
```

**Expected result / takeaway:** The sample assertion passes; CI should run the same commands used locally.

#### Deeper understanding

Tests should run from clean environment and not depend on personal machine.

#### Practice problem and solution

**Problem:** What ensure npm dependency reproducibility?

<details>
<summary>Show solution</summary>

Lockfile and npm ci.

</details>

**My notes:**

### Lesson 451

**GitHub Actions: Create Your First YAML File**

**Explanation.** GitHub Actions workflows are YAML files in .github/workflows with events, jobs, runners and steps.

**Practice / apply.** Create a workflow triggered by pull_request that checks out code and runs tests.

#### Worked example

```yaml
name: CI
on: [pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm ci
      - run: npm test
```

**Expected result / takeaway:** A minimal job checks out source, installs locked dependencies and runs tests; pin reviewed action SHAs for hardened CI.

#### Deeper understanding

A workflow has triggers, jobs, runners and steps.

#### Practice problem and solution

**Problem:** Which trigger checks proposed changes?

<details>
<summary>Show solution</summary>

pull_request with appropriate branch/path policy.

</details>

**My notes:**

### Lesson 452

**GitHub Actions: Success**

**Explanation.** A green job means configured commands exited successfully, not that software is bug-free.

**Practice / apply.** Inspect logs and confirm tests actually executed.

#### Worked example

```text
Example CI log: npm test exits 0 → job success → required check passes.
```

**Expected result / takeaway:** Success means the configured checks passed, not that all production failures are impossible.

#### Deeper understanding

Exit codes determine step success by default.

#### Practice problem and solution

**Problem:** Does echo 'passed' prove tests ran?

<details>
<summary>Show solution</summary>

No; inspect executed command, test count and exit status.

</details>

**My notes:**

### Lesson 453

**GitHub Actions: Failure**

**Explanation.** A failed step should produce diagnostic output and block protected merges when required.

**Practice / apply.** Introduce an intentional failing test on a sandbox branch and inspect the job.

#### Worked example

```js
import assert from 'node:assert/strict';assert.equal(1+1,3);
```

**Expected result / takeaway:** The assertion fails with nonzero exit status, so an appropriately configured CI job fails.

#### Deeper understanding

Failure should be visible and block promotion.

#### Practice problem and solution

**Problem:** How intentionally test CI failure?

<details>
<summary>Show solution</summary>

Add failing assertion on sandbox branch; verify required check fails.

</details>

**My notes:**

### Lesson 454

**Formatting**

**Explanation.** Formatting standardizes code layout; it differs from semantic linting and type checking.

**Practice / apply.** Compare a formatting-only diff with a behavior-changing diff.

#### Worked example

```js
const answer={ name:'Pen',price:150 }; // Prettier formats layout, not business behavior.
```

**Expected result / takeaway:** Formatting standardizes presentation and reduces irrelevant diffs; it does not find all defects.

#### Deeper understanding

Formatting and linting are separate.

#### Practice problem and solution

**Problem:** Can correctly formatted code still contain logic bug?

<details>
<summary>Show solution</summary>

Yes; lint, tests and review complement formatting.

</details>

**My notes:**

### Lesson 455

**Setting Up Prettier**

**Explanation.** Prettier formats source consistently across editors and CI. Pin its version in devDependencies.

**Practice / apply.** npm install -D prettier; add scripts for prettier --write . and prettier --check .

#### Worked example

```bash
npm install -D prettier; npm pkg set 'scripts.format=prettier --write .' 'scripts.format:check=prettier --check .'
```

**Expected result / takeaway:** format writes changes; format:check reports deviations without modifying files.

#### Deeper understanding

Prettier check should not rewrite source in CI.

#### Practice problem and solution

**Problem:** Command for validation only?

<details>
<summary>Show solution</summary>

prettier --check .; format locally then commit.

</details>

**My notes:**

### Lesson 456

**Prettier Config**

**Explanation.** Prettier configuration records team choices such as printWidth and trailing commas. Avoid editor-specific drift.

**Practice / apply.** Add a config and format a sample file twice to verify idempotence.

#### Worked example

```json
{"singleQuote":true,"semi":true,"trailingComma":"none","printWidth":100}
```

**Expected result / takeaway:** Save as .prettierrc.json; consistent preferences apply across editors and CI.

#### Deeper understanding

Pin formatter version to avoid team drift.

#### Practice problem and solution

**Problem:** Where define print width?

<details>
<summary>Show solution</summary>

Shared Prettier config committed with dependency lockfile.

</details>

**My notes:**

### Lesson 457

**Prettier Ignore**

**Explanation.** .prettierignore excludes generated/vendor files; exclusions should be intentional and not hide maintained code.

**Practice / apply.** Ignore dist and coverage; inspect which files prettier --check evaluates.

#### Worked example

```text
node_modules/
dist/
coverage/
package-lock.json
```

**Expected result / takeaway:** Example .prettierignore; exclude generated files intentionally, not source files that should be checked.

#### Deeper understanding

Ignore generated files intentionally.

#### Practice problem and solution

**Problem:** Should source directory be ignored wholesale?

<details>
<summary>Show solution</summary>

No; exclude generated dist/coverage or vendor content, not maintained code.

</details>

**My notes:**

### Lesson 458

**Adding Prettier to the YAML file**

**Explanation.** CI formatting should verify rather than mutate the checked-out code.

**Practice / apply.** Add npm run format:check to the workflow and verify a formatting violation fails.

#### Worked example

```yaml
- run: npm run format:check
```

**Expected result / takeaway:** Place after npm ci in the job steps; formatting deviations fail the check.

#### Deeper understanding

Required formatting check must run before publish.

#### Practice problem and solution

**Problem:** What happens if prettier exits nonzero?

<details>
<summary>Show solution</summary>

Job fails unless explicitly configured to continue; fix local formatting.

</details>

**My notes:**

### Lesson 459

**Linting**

**Explanation.** Linting detects problematic patterns and potential defects; it complements formatter, compiler and tests.

**Practice / apply.** Compare unused variables and syntax formatting as different concerns.

#### Worked example

```js
const unused=42; // no-unused-vars can flag this even when formatting is correct.
```

**Expected result / takeaway:** Linting detects selected code-quality and correctness patterns; it is not a replacement for tests.

#### Deeper understanding

Lint checks patterns, not all runtime correctness.

#### Practice problem and solution

**Problem:** Example rule?

<details>
<summary>Show solution</summary>

no-unused-vars catches unused bindings; tests still check behavior.

</details>

**My notes:**

### Lesson 460

**ESLint Config**

**Explanation.** ESLint configuration defines parser, file scopes and rules; modern versions use flat config by default.

**Practice / apply.** Use the installed version's setup guidance and inspect effective config.

#### Worked example

```js
import js from '@eslint/js';import globals from 'globals';export default [{ignores:['dist/**','coverage/**']},js.configs.recommended,{files:['**/*.js'],languageOptions:{globals:globals.node}}];
```

**Expected result / takeaway:** A flat config selects recommended rules and Node globals; match installed ESLint version.

#### Deeper understanding

ESLint config syntax depends on installed version.

#### Practice problem and solution

**Problem:** How inspect effective rule configuration?

<details>
<summary>Show solution</summary>

npx eslint --print-config app.js.

</details>

**My notes:**

### Lesson 461

**Using ESLint**

**Explanation.** Run lint locally and in CI; auto-fix only supported rules and review resulting changes.

**Practice / apply.** npm run lint; try a safe --fix on a disposable branch.

#### Worked example

```bash
npx eslint .; npx eslint . --fix
```

**Expected result / takeaway:** First reports violations; second fixes only supported rules and must be reviewed.

#### Deeper understanding

Autofix is limited to safe supported rules; inspect diff.

#### Practice problem and solution

**Problem:** How review fixes?

<details>
<summary>Show solution</summary>

Run eslint --fix in lab, then git diff and tests.

</details>

**My notes:**

### Lesson 462

**Configuring ESLint Rules**

**Explanation.** Rules can be off, warn or error and may accept options. Avoid disabling important checks globally to hide a local issue.

**Practice / apply.** Configure no-unused-vars and test a deliberate violation.

#### Worked example

```js
export default [{rules:{'no-unused-vars':'error','no-console':'off'}}];
```

**Expected result / takeaway:** Rule severity controls errors/warnings/off; document intentional exceptions instead of suppressing all checks.

#### Deeper understanding

Rule severity impacts CI exit behavior.

#### Practice problem and solution

**Problem:** What differs warning vs error?

<details>
<summary>Show solution</summary>

Errors fail lint by default; warnings need explicit threshold to fail.

</details>

**My notes:**

### Lesson 463

**Adding ESLint to YAML file**

**Explanation.** Add lint to the CI workflow with clear failure behavior; keep dependencies reproducible.

**Practice / apply.** Run npm ci followed by npm run lint and inspect failure output.

#### Worked example

```yaml
- run: npm run lint
```

**Expected result / takeaway:** A nonzero lint exit should stop CI before merge or publication.

#### Deeper understanding

Lint failure should block publication.

#### Practice problem and solution

**Problem:** Where add lint step?

<details>
<summary>Show solution</summary>

After npm ci, before build/publish.

</details>

**My notes:**

### Lesson 464

**Setting Up Docker**

**Explanation.** A CI container build validates the Dockerfile and creates the deployable artifact. Use trusted bases and cache dependencies safely.

**Practice / apply.** Build the same Dockerfile locally and in CI; inspect image size and layers.

#### Worked example

```bash
docker build -t inventory-api:ci .; docker image ls inventory-api
```

**Expected result / takeaway:** Reproducible build uses lockfile and Dockerfile; verify no secrets enter build context.

#### Deeper understanding

CI build validates Dockerfile against clean context.

#### Practice problem and solution

**Problem:** Why include .dockerignore?

<details>
<summary>Show solution</summary>

Avoid unnecessary files and accidental secret leakage into build context.

</details>

**My notes:**

### Lesson 465

**Private Repository on Docker Hub**

**Explanation.** Private registries restrict artifact access. Use scoped credentials and do not rely on image tags for integrity.

**Practice / apply.** Create a private sandbox repository and document pull permissions.

#### Worked example

```text
Create an authorized private registry repository; grant CI scoped push permission and deployment scoped pull permission.
```

**Expected result / takeaway:** Private visibility alone does not protect credentials or ensure artifact integrity.

#### Deeper understanding

Private registry reduces visibility but needs least privilege.

#### Practice problem and solution

**Problem:** What permissions should deploy credential have?

<details>
<summary>Show solution</summary>

Pull only for intended repository; separate publishing credential.

</details>

**My notes:**

### Lesson 466

**Adding Docker to YAML file**

**Explanation.** Build/push jobs should run only after validation and on intended trusted events. Prefer minimal permissions and pinned action versions/SHAs.

**Practice / apply.** Design separate test and publish jobs with needs and a branch condition.

#### Worked example

```yaml
- run: docker build -t inventory-api:ci .
```

**Expected result / takeaway:** Run after validation; publish only on trusted branch events with appropriate authentication.

#### Deeper understanding

Build and publication should be separated by validation and trust.

#### Practice problem and solution

**Problem:** Should untrusted PR push image to production registry?

<details>
<summary>Show solution</summary>

No; only trusted branch/job with scoped permissions.

</details>

**My notes:**

### Lesson 467

**Docker Auth with GitHub Variables & Secrets**

**Explanation.** GitHub Actions secrets store sensitive credentials; variables store non-sensitive settings. Avoid printing secrets or exposing them to untrusted PR code.

**Practice / apply.** Use a scoped registry token and verify least-privilege workflow permissions.

#### Worked example

```yaml
# In a trusted publish workflow only
- uses: docker/login-action@v3
  with:
    username: ${{ vars.DOCKERHUB_USERNAME }}
    password: ${{ secrets.DOCKERHUB_TOKEN }}
```

**Expected result / takeaway:** Use scoped registry token, never print it or expose it to untrusted PR code; pin reviewed action SHA.

#### Deeper understanding

Secrets should not be exposed to untrusted code.

#### Practice problem and solution

**Problem:** What is safer than broad long-lived cloud keys?

<details>
<summary>Show solution</summary>

Short-lived workload identity/OIDC where supported; scoped secrets otherwise.

</details>

**My notes:**

### Lesson 468

**Testing Our New Docker Hub Job**

**Explanation.** Validate image publication by pulling the exact expected digest and running a smoke test.

**Practice / apply.** Compare build output digest with registry manifest; never deploy a mutable latest tag alone.

#### Worked example

```bash
docker pull USERNAME/inventory-api@sha256:APPROVED_DIGEST
```

**Expected result / takeaway:** A pull by digest verifies that the expected artifact is available; substitute an actual published digest.

#### Deeper understanding

Test published artifact by digest, not merely local tag.

#### Practice problem and solution

**Problem:** How verify exact image?

<details>
<summary>Show solution</summary>

Pull expected digest and run smoke in isolated environment.

</details>

**My notes:**

### Lesson 469

**PR Status Checks**

**Explanation.** Required status checks prevent merging when named checks fail or are missing. Ensure trigger filters do not leave required checks permanently pending.

**Practice / apply.** Open a test PR and confirm checks report their intended status.

#### Worked example

```text
PR required checks: CI / test and CI / lint. Submit failing change → red status → merge blocked.
```

**Expected result / takeaway:** Rules must reference checks that actually run for every protected PR.

#### Deeper understanding

Required status checks must have stable names and run on all targeted PRs.

#### Practice problem and solution

**Problem:** Why can path filters block merge?

<details>
<summary>Show solution</summary>

Skipped required workflows may stay pending; configure policy deliberately.

</details>

**My notes:**

### Lesson 470

**Branch Rulesets (Branch Protection)**

**Explanation.** Rulesets protect branches by requiring review, checks and restrictions on force pushes. Scope bypass permissions carefully.

**Practice / apply.** Configure protections for a sandbox default branch and verify a failing PR cannot merge.

#### Worked example

```text
Ruleset for main: require PR, review, passing status checks; restrict force push and deletion; narrowly scope bypass.
```

**Expected result / takeaway:** Rules protect shared history and automate delivery gates; test on sandbox before enforcing in real repo.

#### Deeper understanding

Rulesets preserve shared history and prevent bypass.

#### Practice problem and solution

**Problem:** Should admins routinely bypass checks?

<details>
<summary>Show solution</summary>

No; narrowly scoped emergency exception with audit trail.

</details>

**My notes:**

### Lesson 471

**CI Outro**

**Explanation.** Review reproducible dependencies, formatting, linting, tests, image build and branch protection.

**Practice / apply.** Sketch a minimal CI DAG and identify what blocks artifact publication.

#### Worked example

```text
CI review: clean install → format/lint/type checks → unit/integration tests → container build → trusted publish.
```

**Expected result / takeaway:** Each stage produces evidence; failed validation prevents promotion.

#### 6. Continuous integration with GitHub Actions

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

#### Deeper understanding

CI should produce reproducible evidence, not just a green badge.

#### Practice problem and solution

**Problem:** What artifacts to retain?

<details>
<summary>Show solution</summary>

Test reports and build digest/provenance; retain according to policy.

</details>

**My notes:**

## Continuous Delivery

### Lesson 472

**Intro**

**Explanation.** Continuous delivery automates release preparation, promotion and verification. Deploy the artifact tested by CI rather than rebuilding differently in production.

**Practice / apply.** Design staging → approval → production promotion using image digests.

#### Worked example

```text
Delivery: promote same image digest from tested staging to production; environment values differ but artifact does not.
```

**Expected result / takeaway:** Do not rebuild a different production image after staging validation.

#### Deeper understanding

CD promotes tested artifact with controlled configuration.

#### Practice problem and solution

**Problem:** Why avoid rebuilding for production?

<details>
<summary>Show solution</summary>

Build drift means deployed artifact differs from staging-tested artifact.

</details>

**My notes:**

### Lesson 473

**Upgrade Our App**

**Explanation.** Prepare application changes with tests, explicit schema compatibility and operational signals.

**Practice / apply.** Add a feature and list required migration, health and rollback checks.

#### Worked example

```text
New product title feature requires API contract, additive DB migration, old-version compatibility, tests and a feature flag if rollout needs one.
```

**Expected result / takeaway:** Plan code and schema changes together, with observable rollout criteria.

#### Deeper understanding

Application changes must consider schema compatibility across versions.

#### Practice problem and solution

**Problem:** What if new app requires column absent on old DB?

<details>
<summary>Show solution</summary>

Expand migration first; deploy compatible code, verify, then contract later.

</details>

**My notes:**

### Lesson 474

**Prepare Your Local Repo**

**Explanation.** Sync the local repository with the intended branch and verify clean builds before changing deployment automation.

**Practice / apply.** git fetch origin; git status; run npm ci and tests.

#### Worked example

```bash
git fetch origin; git status; npm ci; npm test
```

**Expected result / takeaway:** Start with intended branch and reproducible tests; avoid overwriting local work.

#### Deeper understanding

Sync repository without discarding local work.

#### Practice problem and solution

**Problem:** First command before pulling?

<details>
<summary>Show solution</summary>

git status; fetch and inspect divergence.

</details>

**My notes:**

### Lesson 475

**Create Neon Database and Run Migrations**

**Explanation.** Managed PostgreSQL requires scoped credentials, TLS and reproducible migrations. Separate staging and production databases.

**Practice / apply.** Create a test database, run migrations once and verify the schema version.

#### Worked example

```bash
# Set DATABASE_URL securely in your lab environment.
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f migrations/001_create_products.sql
```

**Expected result / takeaway:** Migration runner stops on SQL error. Use a sandbox managed PostgreSQL instance and separate credentials.

#### Deeper understanding

Managed DB setup requires secret handling and migrations.

#### Practice problem and solution

**Problem:** Which privileges should application role avoid?

<details>
<summary>Show solution</summary>

Schema owner/admin rights when only DML needed; migration role separate.

</details>

**My notes:**

### Lesson 476

**Deploying on Render**

**Explanation.** Configure managed hosting with required environment variables, start command and a health endpoint.

**Practice / apply.** Deploy to a test environment and verify logs and HTTPS.

#### Worked example

```text
Configure managed web service with immutable artifact or documented build/start, PORT, DATABASE_URL and /readyz.
```

**Expected result / takeaway:** Verify deployment logs and HTTPS; provider settings vary and are not hardcoded.

#### Deeper understanding

Hosted service must bind injected port and expose readiness.

#### Practice problem and solution

**Problem:** Why localhost-only bind fails in container deployment?

<details>
<summary>Show solution</summary>

Platform ingress cannot reach loopback-only server across namespace.

</details>

**My notes:**

### Lesson 477

**Automate The Deployment**

**Explanation.** Automate deployment only after successful checks and artifact publication. Use narrowly scoped credentials and protect production environments.

**Practice / apply.** Trigger a sandbox deployment after CI; verify the deployed commit/digest.

#### Worked example

```text
Trusted merge event → validated artifact digest → authenticated deployment API → wait for rollout → smoke test.
```

**Expected result / takeaway:** Do not allow untrusted pull-request code to invoke production deployment credentials.

#### Deeper understanding

Deployment automation should authenticate, await outcome and verify.

#### Practice problem and solution

**Problem:** What if deploy API returns accepted?

<details>
<summary>Show solution</summary>

Not enough; observe rollout completion and smoke results.

</details>

**My notes:**

### Lesson 478

**Automate Migrations**

**Explanation.** Automate migrations as a controlled one-off step with locking, timeouts and failure visibility; avoid every replica racing to migrate.

**Practice / apply.** Simulate two deploy attempts and verify migrations serialize or safely fail.

#### Worked example

```text
Single migration job acquires DB advisory lock, applies pending versions, records results, releases lock.
```

**Expected result / takeaway:** Avoid each replica racing to run migrations; test retry and failure handling.

#### Deeper understanding

Migrations require serialization, timeouts and version recording.

#### Practice problem and solution

**Problem:** Why not run migration independently from every replica?

<details>
<summary>Show solution</summary>

Concurrent schema updates can race/lock and break startup; use controlled migration job.

</details>

**My notes:**

### Lesson 479

**Backward-compatible Migrations**

**Explanation.** Backward-compatible migrations allow old and new application versions to coexist during rolling deployment. Avoid destructive changes in the first release.

**Practice / apply.** Plan changing a field from old_name to new_name with overlapping support.

#### Worked example

```text
Old app reads name; new app reads title. During rolling deploy both must remain valid.
```

**Expected result / takeaway:** Use expand/backfill/prepare/switch/contract, not one destructive schema change.

#### Deeper understanding

Backward compatibility enables overlapping releases.

#### Practice problem and solution

**Problem:** Which operations are usually risky early?

<details>
<summary>Show solution</summary>

Dropping/renaming fields old code uses; introducing non-null fields without defaults/backfill.

</details>

**My notes:**

### Lesson 480

**Migrations - Expand**

**Explanation.** Expand schema by adding new nullable columns/tables/indexes before relying on them. Account for DDL locks and database-specific online operations.

**Practice / apply.** Add a nullable column in staging and verify old code still works.

#### Worked example

```sql
ALTER TABLE products ADD COLUMN title text;
```

**Expected result / takeaway:** Adds a nullable column without immediately breaking older readers/writers; consider DDL locks.

#### Deeper understanding

Expand changes add new structures without breaking existing clients.

#### Practice problem and solution

**Problem:** Introduce title field initially.

<details>
<summary>Show solution</summary>

ALTER TABLE products ADD COLUMN title text; evaluate locking.

</details>

**My notes:**

### Lesson 481

**Migrations - Backfill**

**Explanation.** Backfill existing rows in resumable, bounded batches; monitor load and validate completion.

**Practice / apply.** Design an idempotent batch update with a checkpoint and null predicate.

#### Worked example

```sql
WITH batch AS (SELECT id FROM products WHERE title IS NULL ORDER BY id LIMIT 500) UPDATE products p SET title=p.name FROM batch WHERE p.id=batch.id AND p.title IS NULL;
```

**Expected result / takeaway:** Updates bounded rows; repeat until complete and ensure overlapping writers maintain both fields.

#### Deeper understanding

Backfill in bounded resumable batches.

#### Practice problem and solution

**Problem:** How make retry safe?

<details>
<summary>Show solution</summary>

Update only title IS NULL with stable ordered batches; verify counts and reconcile concurrent writes.

</details>

**My notes:**

### Lesson 482

**Migrations - Prepare**

**Explanation.** Prepare application code to handle both schemas; if dual writing, define consistency and failure handling.

**Practice / apply.** Test old and new versions reading/writing during migration.

#### Worked example

```sql
SELECT COUNT(*) FROM products WHERE title IS NULL OR title IS DISTINCT FROM name;
```

**Expected result / takeaway:** Zero indicates no mismatch at the verification moment; coordinate writes to preserve consistency.

#### Deeper understanding

Prepare writers and readers before switching.

#### Practice problem and solution

**Problem:** What if old writer updates name after backfill?

<details>
<summary>Show solution</summary>

Synchronize writes via compatible code or temporary DB mechanism; reconcile before switch.

</details>

**My notes:**

### Lesson 483

**Migrations - Switch**

**Explanation.** Switch reads to the new schema after backfill and verification; use a controlled flag or deployment.

**Practice / apply.** Verify data equality, switch a subset of traffic and monitor errors.

#### Worked example

```sql
SELECT id,title FROM products ORDER BY id LIMIT 100;
```

**Expected result / takeaway:** New readers use title only after backfill, compatible writers and verification; monitor before removing legacy fields.

#### Deeper understanding

Switch reads only after verifying new field.

#### Practice problem and solution

**Problem:** What if mismatch count nonzero?

<details>
<summary>Show solution</summary>

Do not switch; investigate writer synchronization/backfill and fix.

</details>

**My notes:**

### Lesson 484

**Migrations - Contract**

**Explanation.** Contract removes obsolete schema only after no old consumers remain and rollback requirements are satisfied.

**Practice / apply.** Confirm usage telemetry and backup before dropping a legacy column.

#### Worked example

```sql
-- Only after old clients/rollback dependency are retired.
ALTER TABLE products ALTER COLUMN title SET NOT NULL;
-- Recreate required title constraints before dropping legacy name.
```

**Expected result / takeaway:** Contract changes require a separate approved migration and restore/roll-forward plan; destructive steps are not ordinary rollback.

#### Deeper understanding

Contract is delayed until old consumers and rollback dependencies retire.

#### Practice problem and solution

**Problem:** Why not drop name immediately after switch?

<details>
<summary>Show solution</summary>

Old processes/rollback may still require it; destructive change can lose data.

</details>

**My notes:**

### Lesson 485

**Health Checks**

**Explanation.** Health checks gate traffic and deployment success. Set appropriate thresholds, timeouts and startup grace periods.

**Practice / apply.** Test an unhealthy replica and verify routing stops without unnecessary cascading restart.

#### Worked example

```bash
curl -fsS --max-time 5 http://localhost:3000/readyz
```

**Expected result / takeaway:** Pass means service considers itself ready; failure should remove it from traffic without necessarily restarting it.

#### Deeper understanding

Health checks must bound dependency work.

#### Practice problem and solution

**Problem:** If dependency check can hang 30s, what change?

<details>
<summary>Show solution</summary>

Set deadline and threshold; avoid expensive queries in frequent probes.

</details>

**My notes:**

### Lesson 486

**Feature Flags**

**Explanation.** Feature flags separate release from deployment and allow gradual rollout or emergency disablement. Flags require lifecycle and ownership.

**Practice / apply.** Roll out to a test cohort, verify metrics and remove stale flags later.

#### Worked example

```js
const useNewTitle=process.env.FEATURE_TITLE==='true';const label=useNewTitle?row.title:row.name;
```

**Expected result / takeaway:** Flag decouples behavior switch from deployment; define ownership, default and removal plan.

#### Deeper understanding

Flags separate deployment from release but need lifecycle.

#### Practice problem and solution

**Problem:** What metadata for each flag?

<details>
<summary>Show solution</summary>

Owner, default, rollout scope, kill switch, removal date.

</details>

**My notes:**

### Lesson 487

**Rollbacks**

**Explanation.** Rollback restores application behavior, but database changes and external side effects may be irreversible. Plan roll-forward and compatible rollback.

**Practice / apply.** Re-deploy the previous digest in staging; verify it works with the expanded schema.

#### Worked example

```text
Regression after deploying digest B: stop rollout, restore digest A only if schema remains compatible; otherwise roll forward with repair.
```

**Expected result / takeaway:** Application rollback cannot reverse irreversible data changes.

#### Deeper understanding

Rollback restores code, not automatically database data.

#### Practice problem and solution

**Problem:** What if migration deleted data?

<details>
<summary>Show solution</summary>

Rollback may be unsafe; use tested restore or roll-forward repair plan.

</details>

**My notes:**

### Lesson 488

**Professional CI Pipeline**

**Explanation.** Professional CI includes reproducible dependencies, lint/type checks, tests, artifact scanning/build and provenance with least privilege.

**Practice / apply.** Design a parallel-check pipeline whose artifact job runs only after required checks.

#### Worked example

```text
CI DAG: lint/type/test in parallel → integration checks → build/scan/SBOM → publish immutable digest.
```

**Expected result / takeaway:** Use least privilege and reproducible dependencies; attach provenance to artifact.

#### Deeper understanding

Professional CI parallelizes independent checks and builds once.

#### Practice problem and solution

**Problem:** What gates registry publication?

<details>
<summary>Show solution</summary>

Required tests, type/lint checks, artifact scan/provenance and trusted event.

</details>

**My notes:**

### Lesson 489

**Professional CD Pipeline**

**Explanation.** Professional CD promotes immutable artifacts, runs controlled migrations, checks health, observes rollout and stops/rolls back on failure.

**Practice / apply.** Draw deployment gates and define success/failure metrics.

#### Worked example

```text
CD DAG: verified digest → migration gate → staging smoke → canary → evaluate SLOs → expand or rollback.
```

**Expected result / takeaway:** Gate on actual service behavior, not just a successful image build.

#### 7. Continuous delivery and backward-compatible migrations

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

#### Deeper understanding

Professional CD includes rollout monitoring and stop criteria.

#### Practice problem and solution

**Problem:** What metrics trigger rollback?

<details>
<summary>Show solution</summary>

Sustained regression in error rate, latency or critical business outcomes versus baseline.

</details>

**My notes:**

### Lesson 490

**Deploying to PRODUCTION**

**Explanation.** Production deployment needs operational ownership, safe rollout, monitoring and a recovery path. Avoid using production as a test environment.

**Practice / apply.** Write a release runbook with prechecks, rollout, smoke tests and rollback triggers.

#### Worked example

```text
Production checklist: approved digest, migration status, healthy replicas, observed error/latency metrics, incident owner, rollback trigger.
```

**Expected result / takeaway:** Roll out progressively when appropriate and verify user-critical paths.

#### Deeper understanding

Production readiness includes operational ownership.

#### Practice problem and solution

**Problem:** What must a release runbook include?

<details>
<summary>Show solution</summary>

Artifact, migration plan, smoke checks, alert owner, thresholds and recovery steps.

</details>

**My notes:**

### Lesson 491

**Outro**

**Explanation.** Review CI/CD, migrations, health checks, feature flags and rollback.

**Practice / apply.** Explain why a successful build does not guarantee a safe release.

#### Worked example

```text
Release review: compatible schema, artifact identity, health/readiness, flag state, monitoring and recovery.
```

**Expected result / takeaway:** Delivery automation is incomplete without failure and rollback paths.

#### Deeper understanding

Release lessons emphasize compatibility and measurable outcomes.

#### Practice problem and solution

**Problem:** Why does successful rollout not guarantee success?

<details>
<summary>Show solution</summary>

Traffic may be incorrect/slow; monitor user-visible and domain metrics.

</details>

**My notes:**

## Content Delivery Networks

### Lesson 492

**Problems with Origin Servers**

**Explanation.** Origin servers bear all direct request load without an intermediary cache; latency and geography affect users.

**Practice / apply.** Compare distant clients requesting the same static asset from one origin.

#### Worked example

```text
1000 users request the same 1 MB asset directly from origin: roughly 1 GB origin transfer (ignoring overhead).
```

**Expected result / takeaway:** Repeated static traffic consumes origin bandwidth and increases distant-client latency.

#### Deeper understanding

Direct origin traffic repeats transfer and processing.

#### Practice problem and solution

**Problem:** 1000 requests of 1 MB each: approximate origin data?

<details>
<summary>Show solution</summary>

1 GB decimal, ignoring overhead.

</details>

**My notes:**

### Lesson 493

**Solution: CDNs**

**Explanation.** CDNs cache and serve eligible content at distributed edge locations, reducing origin load and latency. Dynamic requests may still reach origin.

**Practice / apply.** Draw user → edge → origin and trace cache hit/miss.

#### Worked example

```text
CDN edge caches asset after miss; subsequent requests hit nearby edge. At 90% hit ratio, roughly 100 of 1000 requests reach origin.
```

**Expected result / takeaway:** Edge caching reduces origin work but dynamic/personalized requests need careful policy.

#### Deeper understanding

CDN cache hits reduce origin load; misses still consume origin work.

#### Practice problem and solution

**Problem:** At 95% hit rate of 1000 requests, origin misses?

<details>
<summary>Show solution</summary>

Approximately 50; assumes all requests cacheable and equal distribution.

</details>

**My notes:**

### Lesson 494

**DDoS Protection**

**Explanation.** CDNs can absorb/filter some DDoS traffic, but protection depends on configuration and origin exposure.

**Practice / apply.** Restrict direct origin access where appropriate and define upstream protection.

#### Worked example

```text
DDoS controls: upstream filtering, rate/connection limits, origin access restrictions, bounded app capacity.
```

**Expected result / takeaway:** A CDN helps only when the origin cannot be trivially bypassed and policy is correctly configured.

#### Deeper understanding

CDN protection can be bypassed if origin remains directly reachable.

#### Practice problem and solution

**Problem:** What protects origin?

<details>
<summary>Show solution</summary>

Restrict ingress to trusted edge where feasible and enforce independent limits.

</details>

**My notes:**

### Lesson 495

**Caching**

**Explanation.** Cache-Control, TTLs, validators and cache keys control reuse. Never cache personalized content publicly without correct isolation.

**Practice / apply.** Compare public,max-age with private,no-store; inspect Age and cache-status headers.

#### Worked example

```http
Cache-Control: public, max-age=31536000, immutable
```

**Expected result / takeaway:** Appropriate for content-hashed public static assets. Never apply blindly to user-specific responses.

#### Deeper understanding

Cache key and headers control reuse across users and variants.

#### Practice problem and solution

**Problem:** How cache versioned assets?

<details>
<summary>Show solution</summary>

Content-hashed URL plus long public max-age and immutable.

</details>

**My notes:**

### Lesson 496

**Reliability**

**Explanation.** Edge redundancy can improve availability and stale-serving behavior, but creates dependencies and invalidation challenges.

**Practice / apply.** Design origin-failure behavior for static assets and non-cacheable APIs.

#### Worked example

```text
Origin outage: immutable cached assets may still be served; uncached/dynamic API calls can fail.
```

**Expected result / takeaway:** Document stale policy and dependency failure behavior; edge reliability is not end-to-end availability.

#### Deeper understanding

CDN may serve cached content when origin fails if policy permits.

#### Practice problem and solution

**Problem:** Can it guarantee dynamic API availability?

<details>
<summary>Show solution</summary>

No; misses and writes depend on origin/backends.

</details>

**My notes:**

### Lesson 497

**Cost**

**Explanation.** CDN costs include requests, data transfer, storage and edge compute; savings depend on cache-hit rate and origin egress.

**Practice / apply.** Estimate cost for a fixture with 90% cache-hit ratio and compare direct serving.

#### Worked example

```text
1 TB delivered, 90% hit ratio → approximately 0.1 TB origin data for cache misses (simplified).
```

**Expected result / takeaway:** Total cost also includes CDN egress, request fees, storage and edge compute; use actual billing units.

#### Deeper understanding

Cache savings depend on bytes, request costs and hit ratio.

#### Practice problem and solution

**Problem:** 10 GB delivered at 90% byte hit: origin transfer?

<details>
<summary>Show solution</summary>

About 1 GB, ignoring revalidation/overhead.

</details>

**My notes:**

### Lesson 498

**Edge Functions**

**Explanation.** Edge functions execute lightweight logic near clients; runtime, CPU, network and state limits differ from origin services.

**Practice / apply.** Implement a simple redirect or header rewrite; keep authoritative writes at an appropriate data layer.

#### Worked example

```js
export default {fetch(request){const url=new URL(request.url);if(url.pathname==='/old')return Response.redirect(new URL('/new',url),302);return new Response('ok');}};
```

**Expected result / takeaway:** Illustrative Fetch-compatible edge handler; runtime syntax differs by provider. Keep heavy/authoritative writes elsewhere.

#### Deeper understanding

Edge runtimes suit small latency-sensitive operations.

#### Practice problem and solution

**Problem:** Should edge handler own long DB transaction?

<details>
<summary>Show solution</summary>

Usually no; consider data locality, runtime limits and consistent write authority.

</details>

**My notes:**

### Lesson 499

**CDN Drawbacks & Gotchas**

**Explanation.** CDN pitfalls include stale content, cache poisoning, wrong cache keys, sensitive data caching and debugging complexity.

**Practice / apply.** Test variants by authorization, locale and query; ensure private responses are not shared.

#### Worked example

```http
Cache-Control: private, no-store
```

**Expected result / takeaway:** For personalized cart/account responses, avoid shared caching. Verify auth, locale, query and content negotiation cannot mix users' data.

#### Deeper understanding

Private content in shared cache risks cross-user disclosure.

#### Practice problem and solution

**Problem:** What header for account page?

<details>
<summary>Show solution</summary>

Cache-Control: private, no-store; verify intermediary policy.

</details>

**My notes:**

### Lesson 500

**Try Out a CDN!**

**Explanation.** Try caching a harmless static asset on a test CDN, configure TTL and verify behavior.

**Practice / apply.** Use curl -I to inspect headers before/after repeated requests and invalidation.

#### Worked example

```bash
curl -I https://YOUR_TEST_CDN_HOST/assets/app.HASH.js
curl -I https://YOUR_TEST_CDN_HOST/assets/app.HASH.js
```

**Expected result / takeaway:** Replace with your own test host; inspect Age and provider cache status; repeated requests should hit eligible cached assets.

#### 9. Content delivery networks and edge caching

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

#### Deeper understanding

Measure cache behavior instead of assuming it.

#### Practice problem and solution

**Problem:** How verify cache hit for test asset?

<details>
<summary>Show solution</summary>

Repeat curl -I; inspect Age/cache-status/provider headers and origin metrics.

</details>

**My notes:**

