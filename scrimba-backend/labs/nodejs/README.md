# Node.js runnable lab workspace

[Node.js module](../../modules/05-nodejs.md) · [Node projects](../../projects/05-nodejs.md) · [Exercises](EXERCISES.md) · [All executable labs](../README.md)

Learn Node as both a backend runtime and a general-purpose programming environment. This lab intentionally has **zero external npm dependencies**. Use Node.js 22 or 24 (supported LTS patch), not a browser. Check the [release schedule](https://nodejs.org/en/about/previous-releases) and [Node 22 API reference](https://nodejs.org/docs/latest-v22.x/api/).

## Start

From the repository root:

```bash
cd scrimba-backend/labs/nodejs
node --version
npm test
npm run demo
npm run toolbox -- --help
```

No npm install is needed. For machine-readable stdout use node src/cli.mjs directly (npm run may print script metadata), for example node src/cli.mjs log-report fixtures/app.log --json. Run each example in this directory. Tests use temporary directories and ephemeral local ports. The expected result is all tests passing; see CI for actual run results if available.

## What to run and what to learn

| Topic | Source | Try |
| --- | --- | --- |
| Module systems | [math.mjs](examples/math.mjs), [legacy.cjs](examples/legacy.cjs), [core.mjs](examples/core.mjs) | npm run demo |
| FS, paths, hashes | [files.mjs](src/files.mjs) | npm run toolbox -- manifest fixtures |
| Buffers, events, crypto, zlib, TCP, timers | [core.mjs](examples/core.mjs) | npm run demo |
| Streams, line framing, compression | [streams.mjs](src/streams.mjs) | npm run toolbox -- log-report fixtures/app.log --json |
| Concurrency, retries, poller | [concurrency.mjs](src/concurrency.mjs) | npm test |
| Child processes, OS, perf, async context | [system.mjs](src/system.mjs) | npm run toolbox -- diagnostics |
| Worker threads | [worker-client.mjs](src/worker-client.mjs), [worker.mjs](src/worker.mjs) | npm run toolbox -- worker-sum 1000 |
| CLI and local persistence | [cli.mjs](src/cli.mjs), [tasks.mjs](src/tasks.mjs) | Follow the task project below |
| Domain validation | [domain.mjs](src/domain.mjs) | npm test |
| Raw HTTP and SSE | [http.mjs](src/http.mjs), [server.mjs](src/server.mjs) | npm run serve |
| Unit and integration tests | [test/](test/) | npm test |

## Lab 1 — Developer toolbox

The CLI reads arguments, calls library functions, prints JSON on stdout and sends errors to stderr. No import of a library starts a CLI or a server.

```bash
npm run toolbox -- log-report fixtures/app.log --json
npm run toolbox -- manifest fixtures
npm run toolbox -- diagnostics
npm run toolbox -- worker-sum 1000
```

The log report has total=5, errors=3, invalid=0, with timeout=2 and database=1. The worker result is 500500. The manifest reports sorted file names, sizes and SHA-256 digests. Runtime diagnostic values depend on your machine.

Use a disposable output directory:

```bash
mkdir -p lab-output
npm run toolbox -- gzip fixtures/app.log lab-output/app.log.gz
npm run toolbox -- task-add lab-output/tasks.json "Learn streams"
npm run toolbox -- task-list lab-output/tasks.json
# Copy the actual ID printed by task-list:
npm run toolbox -- task-done lab-output/tasks.json REPLACE_WITH_TASK_ID
```

Gzip refuses to overwrite an existing destination. The task store writes through a unique temp file and rename; it is intentionally single-writer and not a replacement for a transactional database. Avoid concurrent calls with the same state path. Output is ignored by Git. Do not point the toolbox at sensitive files, untrusted directories or huge datasets.

## Lab 2 — Raw HTTP API and live events

```bash
npm run serve
```

In another terminal:

```bash
curl -i http://127.0.0.1:3000/health
curl -i 'http://127.0.0.1:3000/products?q=pen&limit=1'
curl -i http://127.0.0.1:3000/products/999
curl -i 'http://127.0.0.1:3000/products?limit=0'
curl -i -X POST http://127.0.0.1:3000/products \
  -H 'Content-Type: application/json' -d '{"name":"Mug","priceCents":1200}'
curl -N http://127.0.0.1:3000/events
```

Expected statuses: 200, 200, 404, 400, 201. Keep SSE terminal open and create another product to observe an event. Press Ctrl-C to stop local streams/server. The API is intentionally in-memory and unauthenticated, bound to loopback only. Do not deploy publicly. Use the SQL/security/DevOps chapters before moving beyond the lab.

## Lab 3 — Async concurrency and CPU parallelism

Read [concurrency.mjs](src/concurrency.mjs), then run the focused test:

```bash
node --test test/concurrency.test.mjs
```

Compare bounded async tasks with a worker thread. An async job can wait without blocking the main JS isolate; CPU-intensive JS needs a separate worker or process to execute in parallel. The worker example creates a worker per job only for learning; production uses a bounded pool.

## Lab 4 — File and stream resource safety

Read [files.mjs](src/files.mjs) and [streams.mjs](src/streams.mjs), then:

```bash
node --test test/files.test.mjs
```

Inspect exclusive destination creation, file errors, bounded log processing, deterministic ordering, corrupt JSON handling, cleanup and the single-writer task store.

## Lab 5 — Container packaging

Build the local teaching API as a container (no runtime npm packages needed).

```bash
docker build -t backend-node-lab:local .
docker run --rm -p 127.0.0.1:3000:3000 --name backend-node-lab backend-node-lab:local
```

In another terminal, run curl -fsS http://127.0.0.1:3000/health and docker inspect --format '{{.State.Health.Status}}' backend-node-lab. Stop it with docker stop backend-node-lab. The container binds 0.0.0.0 internally, but host publication is intentionally loopback-only. Do not publish this unauthenticated API to a public interface. The Dockerfile uses a non-root runtime and a bounded health check; pin a reviewed base image digest in production.

**Practice:** observe data reset on recreate, inspect logs, test SIGTERM with an open SSE stream, and explain why this image has no persistent database. See [DevOps](../../modules/11-devops.md).

## Design constraints and next steps

- No authentication or durable data in the raw HTTP lab; do not publish it.
- File tools assume trusted, isolated paths; they do not implement filesystem sandboxing against concurrent adversarial changes.
- Log processing bounds total input, line length and unique reasons; it is a learning implementation, not a production log ingestion engine.
- Retries require an explicit retryable predicate; abort is cooperative. Set an external deadline for real dependencies.
- Avoid uncontrolled worker creation, unbounded queue growth and synchronous work on hot request paths.
- Complete the [exercise workbook](EXERCISES.md) and build the extensions in the [Node project lab](../../projects/05-nodejs.md).
