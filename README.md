# Backend Engineering

An implementation-first curriculum for building services that remain correct under malformed input, concurrent work, dependency failure and production load.

## Audience and prerequisites

This path is for developers who know basic programming and want to build reliable HTTP services. Command-line experience is expected; prior framework or production-operations experience is not. Choose Express/Node.js or FastAPI/Python for a project, then use the other stack to compare trade-offs.

## Learning path

1. [Set up a local practice service](docs/environment-setup.md) with Express or FastAPI in an isolated practice workspace.
2. [Language and runtime course](curriculum/16-week-learning-plan.md) — ordered 16-week progression and project milestones.
3. [Backend guides](guides/README.md) — focused notes on HTTP contracts, data integrity, access control, async work, testing and operations.
4. [Node.js runtime](guides/node-runtime-guide.md) and [raw HTTP server](guides/node-http-server-guide.md) — understand the platform below the framework.
5. [Express production guide](guides/express-production-guide.md) — routing, middleware, errors and service boundaries.
6. Build the [Inventory Reservation API capstone](projects/01-inventory-reservation-api.md) and document invariants, test evidence, failure behavior and operational decisions. Use the [fundamentals reference](guides/backend-fundamentals-reference.md) to choose a guide and companion repository.

## Core progression

`HTTP → API contracts → runtime → persistence → transactions → identity and authorization → testing → async work → reliability → performance → operations`

Choose one primary stack for each project and use the second runtime to compare trade-offs. Framework fluency is not a substitute for understanding protocol semantics, data integrity, concurrency and failure handling.

## Mastery check

For every service feature, be able to explain its contract, validate untrusted input, enforce authorization server-side, persist state safely, test normal and failure paths, observe it in production, and defend its performance and security trade-offs.

## Primary resources

See [docs/resources.md](docs/resources.md) for official language, runtime, protocol, database, security and observability references.

## Repository policy

This repository contains learning material and existing practice code. Use the executable labs and isolated lab directories for new experiments, avoid committing secrets or generated dependencies, and keep examples reproducible.

## Standalone Node.js backend course

- [Backend Engineering Course](scrimba-backend/README.md) — 12 teaching modules, 617 original lessons and 29 supplemental Node.js lessons (646 total) with explanations, worked examples, deeper technical context, practice problems with solutions, and personal notes.
- [Master lesson checklist](scrimba-backend/LESSONS.md) — track your mastery and personal notes.
- [Project lab](scrimba-backend/projects/README.md) — 28 module-specific projects with reference examples, implementation milestones, acceptance tests, and extensions.
- [Executable learning labs](scrimba-backend/labs/README.md) — runnable code for all modules, including a dependency-free Node.js toolbox, HTTP/SSE API and automated tests.
- [Expanded Node.js track](scrimba-backend/modules/05-nodejs.md) — 75 lessons on runtime, built-in modules and general-purpose programming.
