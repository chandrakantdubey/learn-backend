# Backend Engineering

An implementation-first curriculum for building services that remain correct under malformed input, concurrent work, dependency failure and production load.

## Learning path

1. [Language and runtime course](curriculum/16-week-learning-plan.md) — ordered 16-week progression and project milestones.
2. [Backend guides](guides/README.md) — focused notes on HTTP contracts, data integrity, access control, async work, testing and operations.
3. [Node.js runtime](guides/node-runtime-guide.md) and [raw HTTP server](guides/node-http-server-guide.md) — understand the platform below the framework.
4. [Express production guide](guides/express-production-guide.md) — routing, middleware, errors and service boundaries.
5. Build the [Inventory Reservation API capstone](projects/01-inventory-reservation-api.md) and document invariants, test evidence, failure behavior and operational decisions. Use the [fundamentals reference](guides/backend-fundamentals-reference.md) to choose a guide and companion repository.

## Core progression

`HTTP → API contracts → runtime → persistence → transactions → identity and authorization → testing → async work → reliability → performance → operations`

Choose one primary stack for each project and use the second runtime to compare trade-offs. Framework fluency is not a substitute for understanding protocol semantics, data integrity, concurrency and failure handling.

## Mastery check

For every service feature, be able to explain its contract, validate untrusted input, enforce authorization server-side, persist state safely, test normal and failure paths, observe it in production, and defend its performance and security trade-offs.

## Primary resources

See [docs/resources.md](docs/resources.md) for official language, runtime, protocol, database, security and observability references.

## Repository policy

This repository contains Markdown learning material only. Copy examples into a separate practice project when running them.
