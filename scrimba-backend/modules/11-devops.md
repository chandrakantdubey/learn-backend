# 11 — DevOps

[Overview](../README.md) · [Master checklist](../LESSONS.md) · [Note-taking guide](../NOTE-TEMPLATE.md)

82 entries. Independent companion notes based on lesson titles and standard engineering knowledge, not video transcripts. Examples are illustrative; record course-specific differences in your own notes.

### Lesson 419

**Intro to DevOps** · 2:10

**Concept and mental model.** DevOps combines engineering practices and automation for reliable delivery and operations. Treat deployment and observability as part of development.

**Practice / active recall.** Draw commit → build → test → artifact → deploy → observe → rollback.

**My notes:** <!-- Add your own observations here. -->

## Containers & Docker

### Lesson 420

**Intro** · 2:10

**Concept and mental model.** Containers package an application and its userspace dependencies, while sharing the host kernel. They differ from virtual machines, which run separate guest kernels.

**Practice / active recall.** Compare a process in a container with one in a VM.

**My notes:** <!-- Add your own observations here. -->

### Lesson 421

**What is Docker?** · 2:33

**Concept and mental model.** Docker builds images and runs isolated containers using namespaces, resource controls and filesystem layers. Containers are not a substitute for application security.

**Practice / active recall.** Run docker version and docker info; distinguish client, daemon, image and container.

**My notes:** <!-- Add your own observations here. -->

### Lesson 422

**Installing Docker** · 4:23

**Concept and mental model.** Install Docker from the official distribution for your OS; daemon access is highly privileged.

**Practice / active recall.** Verify docker version and run a trusted hello-world image in a local environment.

**My notes:** <!-- Add your own observations here. -->

### Lesson 423

**Docker Images** · 7:08

**Concept and mental model.** An image is a layered immutable filesystem and metadata; tags are mutable pointers, digests identify exact content.

**Practice / active recall.** Run docker image ls and docker image inspect; compare tag vs digest.

**My notes:** <!-- Add your own observations here. -->

### Lesson 424

**Node in a container** · 3:41

**Concept and mental model.** Run Node in a container using a trusted, supported base image. The container exits when its main process exits.

**Practice / active recall.** docker run --rm node:lts node --version; inspect the chosen image.

**My notes:** <!-- Add your own observations here. -->

### Lesson 425

**Containerizing an App Part 1** · 4:53

**Concept and mental model.** A Dockerfile defines reproducible image construction; order dependency manifest copies before application code for cache efficiency.

**Practice / active recall.** Start FROM node:lts-slim, WORKDIR /app, COPY package*.json ./, RUN npm ci.

**My notes:** <!-- Add your own observations here. -->

### Lesson 426

**Containerize an App part 2** · 7:14

**Concept and mental model.** Finish the image with application files and a foreground command; use .dockerignore, non-root user and a suitable production dependency set.

**Practice / active recall.** Build docker build -t demo-api . then run with -p 3000:3000; ensure the app binds 0.0.0.0.

**My notes:** <!-- Add your own observations here. -->

### Lesson 427

**Docker Hub** · 3:24

**Concept and mental model.** A registry stores images; Docker Hub is one registry. Push tagged artifacts, avoid embedding secrets and prefer immutable deployment references.

**Practice / active recall.** Tag a local test image and inspect its manifest; authenticate before pushing only to your own repository.

**My notes:** <!-- Add your own observations here. -->

### Lesson 428

**Development Workflows & Persistence** · 2:14

**Concept and mental model.** Container writable layers are disposable. Persist state using volumes, bind mounts or an external database.

**Practice / active recall.** Create a file in a container, remove it and observe whether it persists.

**My notes:** <!-- Add your own observations here. -->

### Lesson 429

**Named Volume** · 6:03

**Concept and mental model.** Named volumes are managed by Docker and persist beyond individual container lifetimes. Backups and access permissions remain necessary.

**Practice / active recall.** docker volume create demo-data; mount it with -v demo-data:/data; recreate the container.

**My notes:** <!-- Add your own observations here. -->

### Lesson 430

**Bind Mount** · 3:56

**Concept and mental model.** Bind mounts expose a host path inside a container, useful for development but coupled to host filesystem layout and permissions.

**Practice / active recall.** Mount a disposable project directory read-only and compare host/container contents.

**My notes:** <!-- Add your own observations here. -->

### Lesson 431

**Docker Compose Set Up** · 5:10

**Concept and mental model.** Compose declares multi-container services, networks, volumes and configuration in YAML. Dependency startup order does not guarantee readiness.

**Practice / active recall.** Write a compose.yaml for an API and database with a healthcheck.

**My notes:** <!-- Add your own observations here. -->

### Lesson 432

**Docker Compose Implementation** · 7:20

**Concept and mental model.** Run services with docker compose up; inspect logs, stop cleanly and avoid deleting volumes unintentionally.

**Practice / active recall.** docker compose ps; docker compose logs api; docker compose down; explain the effect of down -v.

**My notes:** <!-- Add your own observations here. -->

### Lesson 433

**Docker Outro** · 2:22

**Concept and mental model.** Review image vs container, build caching, registries, volumes and Compose.

**Practice / active recall.** Rebuild the app, recreate it and verify data persists only in intended storage.

**My notes:** <!-- Add your own observations here. -->

## Deployment

### Lesson 434

**Intro** · 3:21

**Concept and mental model.** Deployment moves a tested artifact into a running environment. Define configuration, readiness, secrets, persistence and rollback before exposing traffic.

**Practice / active recall.** List staging and production differences for a demo API.

**My notes:** <!-- Add your own observations here. -->

### Lesson 435

**Code check** · 5:32

**Concept and mental model.** Check build reproducibility, start command, dependency lock, health endpoint and secret handling before deploying.

**Practice / active recall.** Run npm ci, tests and the production start command locally.

**My notes:** <!-- Add your own observations here. -->

### Lesson 436

**The Node Environment** · 5:04

**Concept and mental model.** NODE_ENV is an application convention; runtime behavior depends on libraries. Validate required env vars and never assume production is automatically secure.

**Practice / active recall.** Compare development and production configuration with no secrets committed.

**My notes:** <!-- Add your own observations here. -->

### Lesson 437

**Push to GitHub** · 4:42

**Concept and mental model.** Push reviewed code and lockfiles to GitHub; CI should build from a known commit.

**Practice / active recall.** Verify git status and remote branch before pushing a disposable deployment project.

**My notes:** <!-- Add your own observations here. -->

### Lesson 438

**Render Build Command** · 7:00

**Concept and mental model.** A managed host build command installs dependencies and produces deployable artifacts; start command launches the app.

**Practice / active recall.** Configure npm ci and npm run build if needed; verify expected output in build logs.

**My notes:** <!-- Add your own observations here. -->

### Lesson 439

**Deploy with Docker** · 3:39

**Concept and mental model.** Deploy an OCI image using a supported host configuration and explicit port/environment settings.

**Practice / active recall.** Compare native Node deployment with Docker deployment, including image pull and cold-start costs.

**My notes:** <!-- Add your own observations here. -->

### Lesson 440

**Smoke Test** · 3:48

**Concept and mental model.** Smoke tests check essential deployment behavior quickly; they complement unit/integration tests.

**Practice / active recall.** Request /health and a representative read endpoint with timeouts; fail on unexpected status.

**My notes:** <!-- Add your own observations here. -->

### Lesson 441

**Domain Names** · 7:20

**Concept and mental model.** DNS maps domains to hosting endpoints; TLS certificates authenticate names. Record types and propagation depend on the provider.

**Practice / active recall.** Compare A/AAAA/CNAME records and verify HTTPS certificate hostname.

**My notes:** <!-- Add your own observations here. -->

### Lesson 442

**Database Problems** · 6:17

**Concept and mental model.** Local database files may disappear on ephemeral disks or diverge across replicas. Use managed durable storage and migration/backup procedures.

**Practice / active recall.** Restart a test deployment and verify records persist; compare local SQLite and PostgreSQL.

**My notes:** <!-- Add your own observations here. -->

### Lesson 443

**Staging** · 6:28

**Concept and mental model.** Staging mirrors critical production behavior without sharing production secrets or customer data.

**Practice / active recall.** Create separate databases, credentials and deployment configuration.

**My notes:** <!-- Add your own observations here. -->

### Lesson 444

**Merging** · 3:12

**Concept and mental model.** Merge reviewed changes only after checks pass; integrate deployment with branch policy and artifact provenance.

**Practice / active recall.** Inspect a test PR's diff and status checks before merge.

**My notes:** <!-- Add your own observations here. -->

### Lesson 445

**Alerts and Notifications** · 4:34

**Concept and mental model.** Alerts should be actionable and tied to service impact, not every transient error.

**Practice / active recall.** Define alerts for sustained 5xx rate, latency and failed health checks; include owner/runbook.

**My notes:** <!-- Add your own observations here. -->

### Lesson 446

**health endpoint** · 5:48

**Concept and mental model.** A liveness endpoint indicates process health; readiness indicates ability to serve. Deep dependency checks can cause cascading restarts if used incorrectly.

**Practice / active recall.** Design /livez and /readyz with bounded dependency checks.

**My notes:** <!-- Add your own observations here. -->

### Lesson 447

**Terminating Processes & Signals** · 7:05

**Concept and mental model.** SIGTERM requests graceful termination; stop accepting new work, drain requests and close resources before the platform deadline.

**Practice / active recall.** In a local Node server, handle SIGTERM and call server.close(); test with an in-flight request.

**My notes:** <!-- Add your own observations here. -->

### Lesson 448

**Outro** · 1:12

**Concept and mental model.** Review deployment, config, persistence, health, monitoring and shutdown.

**Practice / active recall.** Write a deploy checklist and rollback procedure for the practice app.

**My notes:** <!-- Add your own observations here. -->

## Continuous Integration

### Lesson 449

**CI/CD** · 4:05

**Concept and mental model.** CI integrates changes frequently and runs automated validation; CD keeps releases deployable or deploys them automatically, depending on policy.

**Practice / active recall.** Trace a PR through checks and distinguish delivery from deployment.

**My notes:** <!-- Add your own observations here. -->

### Lesson 450

**Project Setup** · 3:23

**Concept and mental model.** Prepare an isolated repo with a lockfile, deterministic tests and scripts.

**Practice / active recall.** Ensure npm ci and npm test work from a clean checkout.

**My notes:** <!-- Add your own observations here. -->

### Lesson 451

**GitHub Actions: Create Your First YAML File** · 2:52

**Concept and mental model.** GitHub Actions workflows are YAML files in .github/workflows with events, jobs, runners and steps.

**Practice / active recall.** Create a workflow triggered by pull_request that checks out code and runs tests.

**My notes:** <!-- Add your own observations here. -->

### Lesson 452

**GitHub Actions: Success** · 5:02

**Concept and mental model.** A green job means configured commands exited successfully, not that software is bug-free.

**Practice / active recall.** Inspect logs and confirm tests actually executed.

**My notes:** <!-- Add your own observations here. -->

### Lesson 453

**GitHub Actions: Failure** · 2:41

**Concept and mental model.** A failed step should produce diagnostic output and block protected merges when required.

**Practice / active recall.** Introduce an intentional failing test on a sandbox branch and inspect the job.

**My notes:** <!-- Add your own observations here. -->

### Lesson 454

**Formatting** · 2:10

**Concept and mental model.** Formatting standardizes code layout; it differs from semantic linting and type checking.

**Practice / active recall.** Compare a formatting-only diff with a behavior-changing diff.

**My notes:** <!-- Add your own observations here. -->

### Lesson 455

**Setting Up Prettier** · 2:52

**Concept and mental model.** Prettier formats source consistently across editors and CI. Pin its version in devDependencies.

**Practice / active recall.** npm install -D prettier; add scripts for prettier --write . and prettier --check .

**My notes:** <!-- Add your own observations here. -->

### Lesson 456

**Prettier Config** · 2:10

**Concept and mental model.** Prettier configuration records team choices such as printWidth and trailing commas. Avoid editor-specific drift.

**Practice / active recall.** Add a config and format a sample file twice to verify idempotence.

**My notes:** <!-- Add your own observations here. -->

### Lesson 457

**Prettier Ignore** · 1:59

**Concept and mental model.** .prettierignore excludes generated/vendor files; exclusions should be intentional and not hide maintained code.

**Practice / active recall.** Ignore dist and coverage; inspect which files prettier --check evaluates.

**My notes:** <!-- Add your own observations here. -->

### Lesson 458

**Adding Prettier to the YAML file** · 4:15

**Concept and mental model.** CI formatting should verify rather than mutate the checked-out code.

**Practice / active recall.** Add npm run format:check to the workflow and verify a formatting violation fails.

**My notes:** <!-- Add your own observations here. -->

### Lesson 459

**Linting** · 1:54

**Concept and mental model.** Linting detects problematic patterns and potential defects; it complements formatter, compiler and tests.

**Practice / active recall.** Compare unused variables and syntax formatting as different concerns.

**My notes:** <!-- Add your own observations here. -->

### Lesson 460

**ESLint Config** · 2:12

**Concept and mental model.** ESLint configuration defines parser, file scopes and rules; modern versions use flat config by default.

**Practice / active recall.** Use the installed version's setup guidance and inspect effective config.

**My notes:** <!-- Add your own observations here. -->

### Lesson 461

**Using ESLint** · 1:56

**Concept and mental model.** Run lint locally and in CI; auto-fix only supported rules and review resulting changes.

**Practice / active recall.** npm run lint; try a safe --fix on a disposable branch.

**My notes:** <!-- Add your own observations here. -->

### Lesson 462

**Configuring ESLint Rules** · 3:12

**Concept and mental model.** Rules can be off, warn or error and may accept options. Avoid disabling important checks globally to hide a local issue.

**Practice / active recall.** Configure no-unused-vars and test a deliberate violation.

**My notes:** <!-- Add your own observations here. -->

### Lesson 463

**Adding ESLint to YAML file** · 4:17

**Concept and mental model.** Add lint to the CI workflow with clear failure behavior; keep dependencies reproducible.

**Practice / active recall.** Run npm ci followed by npm run lint and inspect failure output.

**My notes:** <!-- Add your own observations here. -->

### Lesson 464

**Setting Up Docker** · 3:23

**Concept and mental model.** A CI container build validates the Dockerfile and creates the deployable artifact. Use trusted bases and cache dependencies safely.

**Practice / active recall.** Build the same Dockerfile locally and in CI; inspect image size and layers.

**My notes:** <!-- Add your own observations here. -->

### Lesson 465

**Private Repository on Docker Hub** · 2:20

**Concept and mental model.** Private registries restrict artifact access. Use scoped credentials and do not rely on image tags for integrity.

**Practice / active recall.** Create a private sandbox repository and document pull permissions.

**My notes:** <!-- Add your own observations here. -->

### Lesson 466

**Adding Docker to YAML file** · 5:53

**Concept and mental model.** Build/push jobs should run only after validation and on intended trusted events. Prefer minimal permissions and pinned action versions/SHAs.

**Practice / active recall.** Design separate test and publish jobs with needs and a branch condition.

**My notes:** <!-- Add your own observations here. -->

### Lesson 467

**Docker Auth with GitHub Variables & Secrets** · 3:40

**Concept and mental model.** GitHub Actions secrets store sensitive credentials; variables store non-sensitive settings. Avoid printing secrets or exposing them to untrusted PR code.

**Practice / active recall.** Use a scoped registry token and verify least-privilege workflow permissions.

**My notes:** <!-- Add your own observations here. -->

### Lesson 468

**Testing Our New Docker Hub Job** · 2:32

**Concept and mental model.** Validate image publication by pulling the exact expected digest and running a smoke test.

**Practice / active recall.** Compare build output digest with registry manifest; never deploy a mutable latest tag alone.

**My notes:** <!-- Add your own observations here. -->

### Lesson 469

**PR Status Checks** · 3:18

**Concept and mental model.** Required status checks prevent merging when named checks fail or are missing. Ensure trigger filters do not leave required checks permanently pending.

**Practice / active recall.** Open a test PR and confirm checks report their intended status.

**My notes:** <!-- Add your own observations here. -->

### Lesson 470

**Branch Rulesets (Branch Protection)** · 6:02

**Concept and mental model.** Rulesets protect branches by requiring review, checks and restrictions on force pushes. Scope bypass permissions carefully.

**Practice / active recall.** Configure protections for a sandbox default branch and verify a failing PR cannot merge.

**My notes:** <!-- Add your own observations here. -->

### Lesson 471

**CI Outro** · 3:06

**Concept and mental model.** Review reproducible dependencies, formatting, linting, tests, image build and branch protection.

**Practice / active recall.** Sketch a minimal CI DAG and identify what blocks artifact publication.

**My notes:** <!-- Add your own observations here. -->

## Continuous Delivery

### Lesson 472

**Intro** · 0:57

**Concept and mental model.** Continuous delivery automates release preparation, promotion and verification. Deploy the artifact tested by CI rather than rebuilding differently in production.

**Practice / active recall.** Design staging → approval → production promotion using image digests.

**My notes:** <!-- Add your own observations here. -->

### Lesson 473

**Upgrade Our App** · 4:06

**Concept and mental model.** Prepare application changes with tests, explicit schema compatibility and operational signals.

**Practice / active recall.** Add a feature and list required migration, health and rollback checks.

**My notes:** <!-- Add your own observations here. -->

### Lesson 474

**Prepare Your Local Repo** · 3:55

**Concept and mental model.** Sync the local repository with the intended branch and verify clean builds before changing deployment automation.

**Practice / active recall.** git fetch origin; git status; run npm ci and tests.

**My notes:** <!-- Add your own observations here. -->

### Lesson 475

**Create Neon Database and Run Migrations** · 6:30

**Concept and mental model.** Managed PostgreSQL requires scoped credentials, TLS and reproducible migrations. Separate staging and production databases.

**Practice / active recall.** Create a test database, run migrations once and verify the schema version.

**My notes:** <!-- Add your own observations here. -->

### Lesson 476

**Deploying on Render** · 6:50

**Concept and mental model.** Configure managed hosting with required environment variables, start command and a health endpoint.

**Practice / active recall.** Deploy to a test environment and verify logs and HTTPS.

**My notes:** <!-- Add your own observations here. -->

### Lesson 477

**Automate The Deployment** · 6:21

**Concept and mental model.** Automate deployment only after successful checks and artifact publication. Use narrowly scoped credentials and protect production environments.

**Practice / active recall.** Trigger a sandbox deployment after CI; verify the deployed commit/digest.

**My notes:** <!-- Add your own observations here. -->

### Lesson 478

**Automate Migrations** · 4:36

**Concept and mental model.** Automate migrations as a controlled one-off step with locking, timeouts and failure visibility; avoid every replica racing to migrate.

**Practice / active recall.** Simulate two deploy attempts and verify migrations serialize or safely fail.

**My notes:** <!-- Add your own observations here. -->

### Lesson 479

**Backward-compatible Migrations** · 6:22

**Concept and mental model.** Backward-compatible migrations allow old and new application versions to coexist during rolling deployment. Avoid destructive changes in the first release.

**Practice / active recall.** Plan changing a field from old_name to new_name with overlapping support.

**My notes:** <!-- Add your own observations here. -->

### Lesson 480

**Migrations - Expand** · 3:49

**Concept and mental model.** Expand schema by adding new nullable columns/tables/indexes before relying on them. Account for DDL locks and database-specific online operations.

**Practice / active recall.** Add a nullable column in staging and verify old code still works.

**My notes:** <!-- Add your own observations here. -->

### Lesson 481

**Migrations - Backfill** · 3:02

**Concept and mental model.** Backfill existing rows in resumable, bounded batches; monitor load and validate completion.

**Practice / active recall.** Design an idempotent batch update with a checkpoint and null predicate.

**My notes:** <!-- Add your own observations here. -->

### Lesson 482

**Migrations - Prepare** · 3:17

**Concept and mental model.** Prepare application code to handle both schemas; if dual writing, define consistency and failure handling.

**Practice / active recall.** Test old and new versions reading/writing during migration.

**My notes:** <!-- Add your own observations here. -->

### Lesson 483

**Migrations - Switch** · 2:31

**Concept and mental model.** Switch reads to the new schema after backfill and verification; use a controlled flag or deployment.

**Practice / active recall.** Verify data equality, switch a subset of traffic and monitor errors.

**My notes:** <!-- Add your own observations here. -->

### Lesson 484

**Migrations - Contract** · 2:52

**Concept and mental model.** Contract removes obsolete schema only after no old consumers remain and rollback requirements are satisfied.

**Practice / active recall.** Confirm usage telemetry and backup before dropping a legacy column.

**My notes:** <!-- Add your own observations here. -->

### Lesson 485

**Health Checks** · 5:34

**Concept and mental model.** Health checks gate traffic and deployment success. Set appropriate thresholds, timeouts and startup grace periods.

**Practice / active recall.** Test an unhealthy replica and verify routing stops without unnecessary cascading restart.

**My notes:** <!-- Add your own observations here. -->

### Lesson 486

**Feature Flags** · 3:51

**Concept and mental model.** Feature flags separate release from deployment and allow gradual rollout or emergency disablement. Flags require lifecycle and ownership.

**Practice / active recall.** Roll out to a test cohort, verify metrics and remove stale flags later.

**My notes:** <!-- Add your own observations here. -->

### Lesson 487

**Rollbacks** · 7:54

**Concept and mental model.** Rollback restores application behavior, but database changes and external side effects may be irreversible. Plan roll-forward and compatible rollback.

**Practice / active recall.** Re-deploy the previous digest in staging; verify it works with the expanded schema.

**My notes:** <!-- Add your own observations here. -->

### Lesson 488

**Professional CI Pipeline** · 3:52

**Concept and mental model.** Professional CI includes reproducible dependencies, lint/type checks, tests, artifact scanning/build and provenance with least privilege.

**Practice / active recall.** Design a parallel-check pipeline whose artifact job runs only after required checks.

**My notes:** <!-- Add your own observations here. -->

### Lesson 489

**Professional CD Pipeline** · 5:54

**Concept and mental model.** Professional CD promotes immutable artifacts, runs controlled migrations, checks health, observes rollout and stops/rolls back on failure.

**Practice / active recall.** Draw deployment gates and define success/failure metrics.

**My notes:** <!-- Add your own observations here. -->

### Lesson 490

**Deploying to PRODUCTION** · 6:20

**Concept and mental model.** Production deployment needs operational ownership, safe rollout, monitoring and a recovery path. Avoid using production as a test environment.

**Practice / active recall.** Write a release runbook with prechecks, rollout, smoke tests and rollback triggers.

**My notes:** <!-- Add your own observations here. -->

### Lesson 491

**Outro** · 3:30

**Concept and mental model.** Review CI/CD, migrations, health checks, feature flags and rollback.

**Practice / active recall.** Explain why a successful build does not guarantee a safe release.

**My notes:** <!-- Add your own observations here. -->

## Content Delivery Networks

### Lesson 492

**Problems with Origin Servers** · 2:37

**Concept and mental model.** Origin servers bear all direct request load without an intermediary cache; latency and geography affect users.

**Practice / active recall.** Compare distant clients requesting the same static asset from one origin.

**My notes:** <!-- Add your own observations here. -->

### Lesson 493

**Solution: CDNs** · 2:23

**Concept and mental model.** CDNs cache and serve eligible content at distributed edge locations, reducing origin load and latency. Dynamic requests may still reach origin.

**Practice / active recall.** Draw user → edge → origin and trace cache hit/miss.

**My notes:** <!-- Add your own observations here. -->

### Lesson 494

**DDoS Protection** · 2:14

**Concept and mental model.** CDNs can absorb/filter some DDoS traffic, but protection depends on configuration and origin exposure.

**Practice / active recall.** Restrict direct origin access where appropriate and define upstream protection.

**My notes:** <!-- Add your own observations here. -->

### Lesson 495

**Caching** · 2:46

**Concept and mental model.** Cache-Control, TTLs, validators and cache keys control reuse. Never cache personalized content publicly without correct isolation.

**Practice / active recall.** Compare public,max-age with private,no-store; inspect Age and cache-status headers.

**My notes:** <!-- Add your own observations here. -->

### Lesson 496

**Reliability** · 2:59

**Concept and mental model.** Edge redundancy can improve availability and stale-serving behavior, but creates dependencies and invalidation challenges.

**Practice / active recall.** Design origin-failure behavior for static assets and non-cacheable APIs.

**My notes:** <!-- Add your own observations here. -->

### Lesson 497

**Cost** · 2:40

**Concept and mental model.** CDN costs include requests, data transfer, storage and edge compute; savings depend on cache-hit rate and origin egress.

**Practice / active recall.** Estimate cost for a fixture with 90% cache-hit ratio and compare direct serving.

**My notes:** <!-- Add your own observations here. -->

### Lesson 498

**Edge Functions** · 2:52

**Concept and mental model.** Edge functions execute lightweight logic near clients; runtime, CPU, network and state limits differ from origin services.

**Practice / active recall.** Implement a simple redirect or header rewrite; keep authoritative writes at an appropriate data layer.

**My notes:** <!-- Add your own observations here. -->

### Lesson 499

**CDN Drawbacks & Gotchas** · 2:41

**Concept and mental model.** CDN pitfalls include stale content, cache poisoning, wrong cache keys, sensitive data caching and debugging complexity.

**Practice / active recall.** Test variants by authorization, locale and query; ensure private responses are not shared.

**My notes:** <!-- Add your own observations here. -->

### Lesson 500

**Try Out a CDN!** · 4:47

**Concept and mental model.** Try caching a harmless static asset on a test CDN, configure TTL and verify behavior.

**Practice / active recall.** Use curl -I to inspect headers before/after repeated requests and invalidation.

**My notes:** <!-- Add your own observations here. -->

